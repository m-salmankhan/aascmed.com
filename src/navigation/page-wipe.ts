import { gsap } from 'gsap/gsap-core';

const storageKey = 'aascmed:page-wipe';
const root = document.documentElement;
const motion = matchMedia('(prefers-reduced-motion: no-preference) and (forced-colors: none)');
const growDuration = 0.62;

type Point = { x: number; y: number };
type Wipe = Point & { progress: number };
type NavigateEvent = Event & {
  destination: { url: string };
  signal: AbortSignal;
};

const browser = window as Window & {
  navigation?: EventTarget;
};

function contour({ x, y, progress }: Wipe, phase: number) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) * 1.06 * progress;
  // Settle the edge near full cover so it reaches the corners without oversizing the blob.
  const wobble = Math.min(1, (1 - progress) * 3);
  const pointCount = 24;
  const points = Array.from({ length: pointCount }, (_, index) => {
    const angle = index * 2 * Math.PI / pointCount;
    const edge = 1 + wobble * (0.035 * Math.sin(5 * angle + phase) + 0.015 * Math.cos(8 * angle - phase));
    return { x: x + radius * edge * Math.cos(angle), y: y + radius * edge * Math.sin(angle) };
  });
  const midpoint = (a: Point, b: Point) => `${((a.x + b.x) / 2).toFixed(2)} ${((a.y + b.y) / 2).toFixed(2)}`;
  return `M${midpoint(points[pointCount - 1], points[0])} ${points.map((point, index) =>
    `Q${point.x.toFixed(2)} ${point.y.toFixed(2)} ${midpoint(point, points[(index + 1) % points.length])}`).join(' ')} Z`;
}

type Tween = ReturnType<typeof gsap.to>;
let outgoing: { to: string; tween: Tween; prefetch: HTMLElement; handoff?: string } | undefined;

function clearOverlay() {
  delete root.dataset.pageWipe;
  root.style.removeProperty('--page-wipe-shape');
}

function clearOutgoing() {
  if (outgoing?.handoff) {
    try {
      if (sessionStorage.getItem(storageKey) === outgoing.handoff) sessionStorage.removeItem(storageKey);
    } catch {}
  }
  outgoing?.tween.kill();
  outgoing?.prefetch.remove();
  outgoing = undefined;
  if (root.dataset.pageWipe === 'out') clearOverlay();
}

function shape(wipe: Wipe, phase: number) {
  return `path("${contour(wipe, phase)}")`;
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
      link.matches('[download], [ping], [referrerpolicy], [rel~="noreferrer"], [attributionsrc]') ||
      !URL.canParse(link.href, location.href)) return;
  const destination = new URL(link.href, location.href);
  if (destination.origin !== location.origin || !destination.pathname.endsWith('/') ||
      (destination.pathname === location.pathname && destination.search === location.search)) return;
  try { sessionStorage.getItem(storageKey); } catch { return; }

  event.preventDefault();
  if (outgoing) return;
  const prefetch = prefetchPage(destination.href);
  const bounds = link.getBoundingClientRect();
  const point = event.detail === 0
    ? { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
    : { x: event.clientX, y: event.clientY };
  const wipe = { ...point, progress: 0 };
  root.style.setProperty('--page-wipe-shape', shape(wipe, 0));
  root.dataset.pageWipe = 'out';
  const tween = gsap.to(wipe, {
    progress: 1,
    duration: growDuration,
    ease: 'sine.inOut',
    onUpdate: () => root.style.setProperty('--page-wipe-shape',
      wipe.progress === 1 ? 'none' : shape(wipe, wipe.progress * 5)),
    onComplete: () => setTimeout(() => {
      const current = outgoing;
      if (!current || current.tween !== tween) return;
      if (motion.matches) {
        try {
          const frames = Array.from({ length: 31 }, (_, step) => {
            const time = step / 30;
            const radius = 1 - Math.sin(time * Math.PI / 2);
            return shape({ ...point, progress: radius }, 5 + time * 5);
          });
          const handoff = JSON.stringify({ ...point, frames, to: destination.href, expires: Date.now() + 30_000 });
          sessionStorage.setItem(storageKey, handoff);
          current.handoff = handoff;
        } catch {}
      }
      location.assign(destination.href);
    }, 0),
  });
  outgoing = { to: destination.href, tween, prefetch };
});

browser.navigation?.addEventListener('navigate', (rawEvent) => {
  const event = rawEvent as NavigateEvent;
  const current = outgoing;
  if (!current) return;
  if (event.destination.url !== current.to || current.tween.progress() !== 1) {
    clearOutgoing();
    return;
  }
  event.signal.addEventListener('abort', () => {
    if (outgoing === current) clearOutgoing();
  }, { once: true });
});

window.addEventListener('pageswap', ({ viewTransition }) => {
  if (!outgoing?.handoff) viewTransition?.skipTransition();
});
window.addEventListener('pageshow', ({ persisted }) => {
  if (persisted) clearOutgoing();
});
