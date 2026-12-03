export {};

const storageKey = 'aascmed:page-wipe';
const root = document.documentElement;
const motion = matchMedia('(prefers-reduced-motion: no-preference) and (forced-colors: none)');
const growDuration = 620;
type NavigateEvent = Event & {
  destination: { url: string };
  signal: AbortSignal;
};

type Outgoing = {
  to: string;
  timer: number;
  prefetch: HTMLElement;
  handoff?: string;
  committing?: boolean;
};

const browser = window as Window & { navigation?: EventTarget };
let outgoing: Outgoing | undefined;

function removeHandoff(current: Outgoing) {
  if (!current.handoff) return;
  try {
    if (sessionStorage.getItem(storageKey) === current.handoff) sessionStorage.removeItem(storageKey);
  } catch {}
  delete current.handoff;
}

function clearOutgoing() {
  if (!outgoing) return;
  removeHandoff(outgoing);
  clearTimeout(outgoing.timer);
  outgoing.prefetch.remove();
  outgoing = undefined;
  delete root.dataset.pageWipe;
}

function prefetchPage(url: string) {
  if (HTMLScriptElement.supports?.('speculationrules')) {
    const rules = document.createElement('script');
    rules.type = 'speculationrules';
    rules.textContent = JSON.stringify({ prefetch: [{ urls: [url], eagerness: 'immediate' }] });
    return document.head.appendChild(rules);
  }
  const hint = document.createElement('link');
  hint.rel = 'prefetch';
  hint.href = url;
  return document.head.appendChild(hint);
}

window.addEventListener('click', (event) => {
  if (!motion.matches || event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = event.composedPath()[0];
  const link = target instanceof Element && target.closest('a[href]');
  if (!(link instanceof HTMLAnchorElement) || (link.target && link.target.toLowerCase() !== '_self') ||
      link.matches('[download], [ping], [referrerpolicy], [rel~="noreferrer"], [attributionsrc]')) return;
  let destination: URL;
  try { destination = new URL(link.href, location.href); } catch { return; }
  if (destination.origin !== location.origin || !destination.pathname.endsWith('/') ||
      (destination.pathname === location.pathname && destination.search === location.search)) return;
  try { sessionStorage.getItem(storageKey); } catch { return; }

  event.preventDefault();
  if (outgoing) return;
  const prefetch = prefetchPage(destination.href);
  const bounds = link.getBoundingClientRect();
  const x = event.detail === 0 ? bounds.x + bounds.width / 2 : event.clientX;
  const y = event.detail === 0 ? bounds.y + bounds.height / 2 : event.clientY;
  root.style.setProperty('--page-wipe-x', `${x}px`);
  root.style.setProperty('--page-wipe-y', `${y}px`);
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty('--page-wipe-scale', String(2.16 * radius / 160));
  root.dataset.pageWipe = 'out';
  const timer = window.setTimeout(() => {
    const current = outgoing;
    if (!current) return;
    current.committing = true;
    if (motion.matches) {
      root.dataset.pageWipe = 'hold';
      try {
        const handoff = JSON.stringify({ x, y, to: destination.href, expires: Date.now() + 30_000 });
        sessionStorage.setItem(storageKey, handoff);
        current.handoff = handoff;
      } catch {}
    }
    // Slow responses release the current page instead of leaving a green screen.
    current.timer = window.setTimeout(() => {
      removeHandoff(current);
      if (root.dataset.pageWipe === 'hold') root.dataset.pageWipe = 'reveal';
      current.timer = window.setTimeout(clearOutgoing, 700);
    }, 1500);
    location.assign(destination.href);
  }, growDuration);
  outgoing = { to: destination.href, timer, prefetch };
});

browser.navigation?.addEventListener('navigate', (rawEvent) => {
  const event = rawEvent as NavigateEvent;
  const current = outgoing;
  if (!current) return;
  if (event.destination.url !== current.to || !current.committing) {
    clearOutgoing();
    return;
  }
  event.signal.addEventListener('abort', () => {
    if (outgoing === current) clearOutgoing();
  }, { once: true });
});

window.addEventListener('pageswap', ({ viewTransition }) => {
  if (outgoing?.handoff) clearTimeout(outgoing.timer);
  else viewTransition?.skipTransition();
});
window.addEventListener('pageshow', ({ persisted }) => {
  if (persisted) clearOutgoing();
});
