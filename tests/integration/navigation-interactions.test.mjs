// Run the pre-refactor component and current component in the same browser/build.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import navigationHelpers from '../ui/helpers.js';
import { chromium, expect } from '@playwright/test';
import { startFixtureCms, fixtureToken } from '../fixtures/astro-cms/server.mjs';
import { availablePort, command, build, ready, stop } from '../fixtures/astro-cms/process.mjs';

const temporary = [
  new URL('../../src/components/header/__legacy-navigation.tsx', import.meta.url),
  new URL('../../src/components/header/__motion-fixture.tsx', import.meta.url),
  new URL('../../src/pages/verification-navigation-original.astro', import.meta.url),
  new URL('../../src/pages/verification-navigation-current.astro', import.meta.url),
];
const font = (await readFile(new URL('../../src/server/media/assets/Poppins-ExtraBold.ttf', import.meta.url))).toString('base64');

async function finishAnimations(locator) {
  await locator.evaluate(element => Promise.allSettled(element.getAnimations({ subtree: true }).map(animation => animation.finished)));
}

async function sampleTransform(locator) {
  await expect.poll(() => locator.evaluate(element => element.getAnimations().some(animation => 'transitionProperty' in animation && animation.transitionProperty === 'transform'))).toBe(true);
  return locator.evaluate(async element => {
    const animation = element.getAnimations().find(animation => 'transitionProperty' in animation && animation.transitionProperty === 'transform');
    animation.pause();
    await animation.ready;
    const duration = Number(animation.effect.getTiming().duration);
    const keyframes = animation.effect.getKeyframes();
    const frames = [];
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      animation.currentTime = duration * progress;
      frames.push(getComputedStyle(element).transform);
    }
    animation.finish();
    await animation.finished;
    return { duration, easing: keyframes[0].easing, keyframes: keyframes.map(frame => frame.transform), frames };
  });
}

async function interactionContract(page, origin, legacy) {
  assert.equal((await page.goto(`${origin}/verification-navigation-${legacy ? 'original' : 'current'}/`, { waitUntil: 'domcontentloaded' })).status(), 200);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  const nav = page.locator('nav').first();
  const toggle = legacy ? nav.getByRole('button', { name: 'Menu', exact: true }) : nav.locator('summary');
  const panel = legacy ? nav.locator('ul').first() : nav.locator('.mobile-menu-content');
  const logo = nav.locator('a').filter({ has: page.locator('svg') }).first();
  const visibleLogo = logo.locator('svg:visible');
  const result = {};

  result.logoMotion = await visibleLogo.evaluate(svg => { const s = getComputedStyle(svg); return [s.transitionProperty, s.transitionDuration, s.transitionTimingFunction]; });
  await logo.focus();
  await expect(logo).toBeFocused();
  result.logoFocusAnimation = await sampleTransform(visibleLogo);
  result.logoFocused = await visibleLogo.evaluate(svg => getComputedStyle(svg).transform);
  await toggle.focus();
  result.logoBlurAnimation = await sampleTransform(visibleLogo);
  result.logoResting = await visibleLogo.evaluate(svg => getComputedStyle(svg).transform);
  await logo.evaluate(a => a.addEventListener('click', event => event.preventDefault(), { once: true }));
  const logoBox = await visibleLogo.boundingBox();
  await page.mouse.move(logoBox.x + logoBox.width / 2, logoBox.y + logoBox.height / 2);
  await page.mouse.down();
  await logo.evaluate(a => a.blur());
  result.logoPressAnimation = await sampleTransform(visibleLogo);
  result.logoPressed = await visibleLogo.evaluate(svg => getComputedStyle(svg).transform);
  await page.mouse.up();
  result.logoReleaseAnimation = await sampleTransform(visibleLogo);
  await toggle.focus();
  result.iconFocusAnimation = await sampleTransform(toggle.locator('svg'));
  result.toggleFocused = await toggle.evaluate(element => {
    const s = getComputedStyle(element), icon = getComputedStyle(element.querySelector('svg'));
    return { background: s.backgroundColor, color: s.color, paddingInline: s.paddingInline,
      icon: { fill: icon.fill, transform: icon.transform, property: icon.transitionProperty, duration: icon.transitionDuration, easing: icon.transitionTimingFunction } };
  });
  await page.locator('#main a').focus();
  result.iconBlurAnimation = await sampleTransform(toggle.locator('svg'));
  result.toggleResting = await toggle.evaluate(element => { const s = getComputedStyle(element), icon = getComputedStyle(element.querySelector('svg')); return { background: s.backgroundColor, color: s.color, fill: icon.fill, transform: icon.transform }; });

  await toggle.click();
  await finishAnimations(panel);
  await expect(nav.getByRole('link', { name: 'Our Team', exact: true })).toBeVisible();
  const list = legacy ? panel : panel.locator('ul');
  result.toggleHeight = (await toggle.boundingBox()).height;
  result.expanded = await list.evaluate(element => {
    const links = [...element.querySelectorAll('a')];
    return { shortestLink: Math.min(...links.map(link => link.getBoundingClientRect().height)),
      links: links.map(link => [link.textContent, link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')]) };
  });
  const active = nav.getByRole('link', { name: 'Blog', exact: true });
  await active.hover();
  result.activeHover = await active.evaluate(a => { const s = getComputedStyle(a); return [s.backgroundColor, s.color, s.borderBottomColor]; });
  const team = nav.getByRole('link', { name: 'Our Team', exact: true });
  await team.hover();
  result.hover = await team.evaluate(a => { const s = getComputedStyle(a); return [s.backgroundColor, s.color, s.borderBottomColor]; });
  await team.focus();
  result.linkFocus = await team.evaluate(a => { const s = getComputedStyle(a); return [s.backgroundColor, s.color, s.borderBottomColor]; });
  await (legacy ? toggle : panel.getByRole('button', { name: 'Close menu' })).click();
  await finishAnimations(panel);
  await expect(team).toBeHidden();

  const skip = page.getByRole('link', { name: 'Skip to main content', exact: true });
  await skip.focus();
  result.skipFocus = await skip.evaluate(a => { const s = getComputedStyle(a); return [s.backgroundColor, s.color, s.boxShadow, s.fontWeight, s.position]; });
  return result;
}

test('navigation opens a full-screen dialog and keeps the existing links and focus effects', { timeout: 240000 }, async () => {
  const cms = await startFixtureCms();
  const env = { ...process.env, STRAPI_API_URL: cms.origin, STRAPI_TOKEN: fixtureToken, STRAPI_MEDIA_ORIGINS: cms.origin, ASTRO_CONTENT_MODE: 'published', PUBLIC_MAPBOX_API_KEY: '' };
  const created = [];
  let server;
  let browser;
  try {
    const original = await readFile(new URL('../fixtures/navigation/original-navigation.tsx', import.meta.url), 'utf8');
    const adapter = `import { ReactPage } from '../ReactPage';
import { Container } from '../containers';
import { Navigation as Original } from './__legacy-navigation';
import { Navigation as Current } from './navigation';
export function MotionFixture({ legacy }: { legacy: boolean }) {
  return <ReactPage pathname="/blog/" announcement={null}><header style={{background:'#1C5E38',padding:'2rem 0'}}><Container>{legacy ? <Original frontPage={false} /> : <Current frontPage={false} />}</Container></header><main id="main"><h1>Interaction fixture</h1><a href="#main">After navigation</a></main></ReactPage>;
}`;
    const route = legacy => `---\nimport SitePage from '../layouts/SitePage.astro';\nimport { MotionFixture } from '../components/header/__motion-fixture';\n---\n<SitePage title="Navigation interaction fixture" description="Local test fixture" pathname="/verification-navigation-${legacy ? 'original' : 'current'}/"><MotionFixture legacy={${legacy}} client:load /></SitePage>`;
    for (const [index, contents] of [original, adapter, route(true), route(false)].entries()) {
      await writeFile(temporary[index], contents, { flag: 'wx' });
      created.push(temporary[index]);
    }
    await build('astro.config.ts', env);
    const port = await availablePort();
    const origin = `http://127.0.0.1:${port}`;
    server = command(['node_modules/astro/bin/astro.mjs', 'preview', '--host', '127.0.0.1', '--port', String(port)], env);
    await ready(server, origin);
    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: `@font-face{font-family:Poppins;src:url(data:font/ttf;base64,${font});font-weight:800;}` });
      return ['127.0.0.1', 'localhost'].includes(url.hostname) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const originalContract = await interactionContract(page, origin, true);
    const currentContract = await interactionContract(page, origin, false);
    // The header and link focus styles are shared with the original navigation.
    for (const key of ['logoFocusAnimation', 'logoBlurAnimation', 'logoPressAnimation', 'logoReleaseAnimation', 'iconFocusAnimation', 'iconBlurAnimation', 'logoMotion', 'logoFocused', 'logoPressed', 'logoResting', 'toggleFocused', 'toggleResting', 'hover', 'activeHover', 'linkFocus', 'skipFocus']) {
      assert.deepEqual(currentContract[key], originalContract[key], key);
    }
    assert.equal(currentContract.logoFocused, 'matrix(0.8, 0, 0, 0.8, 0, 0)', 'logo actually scales on focus');
    assert.deepEqual(currentContract.expanded.links, originalContract.expanded.links, 'all link destinations/targets retained');
    assert.ok(currentContract.toggleHeight >= 44, 'the mobile toggle has a 44px touch target');
    assert.ok(currentContract.expanded.shortestLink >= 44, 'every mobile link has a 44px touch target');

    await page.goto(`${origin}/verification-navigation-current/`);
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    const summary = page.locator('summary');
    const details = page.locator('.mobile-menu');
    const panel = details.locator('dialog');
    const close = panel.getByRole('button', { name: 'Close menu' });
    const main = page.locator('#main');
    const mainBefore = await main.boundingBox();

    await summary.click();
    await expect(panel).toHaveAttribute('open', '');
    const slide = await panel.evaluate(element => {
      const animation = element.getAnimations()[0];
      animation.pause();
      animation.currentTime = 0;
      const start = element.getBoundingClientRect().left;
      animation.currentTime = 120;
      const midway = element.getBoundingClientRect().left;
      return { start, midway, width: innerWidth };
    });
    assert.equal(Math.round(slide.start), slide.width, 'the dialog enters from the right edge');
    assert.ok(slide.midway > 0 && slide.midway < slide.start, 'the dialog moves toward the viewport');
    await page.keyboard.press('Escape');
    await expect(details).not.toHaveAttribute('open');
    await expect(summary).toBeFocused();

    await summary.click();
    await finishAnimations(panel);
    await expect(panel).toHaveCSS('backdrop-filter', 'blur(12px)');
    assert.deepEqual(await panel.boundingBox(), { x: 0, y: 0, width: 390, height: 844 });
    assert.deepEqual(await main.boundingBox(), mainBefore, 'opening the dialog does not move the page');
    await expect(close).toBeFocused();
    await page.locator('#main a').evaluate(element => element.focus());
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(panel.getByRole('link', { name: 'Contact' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(panel.getByRole('link', { name: 'Patient Education' })).toBeFocused();
    await close.click();
    await expect(details).not.toHaveAttribute('open');
    await expect(summary).toBeFocused();

    await summary.click();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(details).not.toHaveAttribute('open');
    await expect(page.locator('.desktop-links a').first()).toBeFocused();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(summary).toBeFocused();

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await summary.click();
    await expect(panel).toBeVisible();
    assert.equal(await panel.evaluate(element => element.getAnimations().length), 0);
    await close.click();
    await expect(details).not.toHaveAttribute('open');

    await page.setViewportSize({ width: 320, height: 256 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await summary.evaluate(element => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await summary.click();
    await page.keyboard.press('Shift+Tab');
    assert.ok(await panel.evaluate(element => element.scrollTop > 0));
    await page.keyboard.press('Escape');
    await expect(summary).toBeFocused();
    await summary.click();
    await expect(close).toBeFocused();
    assert.equal(await panel.evaluate(element => element.scrollTop), 0, 'reopening brings Close back into view');
    await close.click();
    await page.evaluate(() => { document.documentElement.style.removeProperty('font-size'); });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ forcedColors: 'active' });
    await summary.press('Enter');
    await page.keyboard.press('Tab');
    const focusedLink = panel.getByRole('link', { name: 'Patient Education' });
    await expect(focusedLink).toBeFocused();
    await expect(focusedLink).toHaveCSS('outline-style', 'solid');
    await expect(focusedLink).toHaveCSS('outline-width', '2px');
    await page.keyboard.press('Escape');
    await expect(summary).toBeFocused();
    await page.emulateMedia({ forcedColors: 'none' });

    // Pointer exits must not leave a remembered link that steals focus on resize.
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator('.desktop-links a').first().focus();
    await page.locator('#main h1').click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(summary).not.toBeFocused();
    await summary.focus();
    await page.locator('#main h1').click();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(page.locator('.desktop-links a').first()).not.toBeFocused();
    // Run the same navigation journey used by media.spec.js at both viewports.
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await navigationHelpers.checkResponsiveNavigation(page, `${origin}/verification-navigation-current/`);
    }

    let delayIncomingBundle = false;
    await page.route('**/_astro/page-wipe.*.js', async route => {
      if (delayIncomingBundle) await new Promise(resolve => setTimeout(resolve, 2400));
      await route.continue();
    });
    await page.addInitScript(() => {
      if (location.search === '?skip-native-wipe') {
        for (let scope = window; scope; scope = Object.getPrototypeOf(scope)) {
          if (!Object.hasOwn(scope, 'onpagereveal')) continue;
          delete scope.onpagereveal;
          break;
        }
      }
      const origin = JSON.parse(sessionStorage.getItem('aascmed:page-wipe') || 'null');
      const cover = () => {
        const style = getComputedStyle(document.documentElement, '::before');
        return [style.backgroundColor, style.transform];
      };
      window.addEventListener('pageswap', ({ viewTransition }) => {
        if (document.documentElement.dataset.pageWipe === 'hold') {
          sessionStorage.setItem('test:page-wipe-cover', JSON.stringify(cover()));
        }
        if (location.search === '?skip-native-wipe') viewTransition?.skipTransition();
      });
      window.addEventListener('pagereveal', ({ viewTransition }) => {
        window.wipeUsedNativeTransition = Boolean(viewTransition);
        window.wipeOrigin = origin ? { x: origin.x, y: origin.y } : null;
        window.wipeOutgoingCover = JSON.parse(sessionStorage.getItem('test:page-wipe-cover') || 'null');
        sessionStorage.removeItem('test:page-wipe-cover');
        if (!origin) return;
        window.wipeIncomingCover = cover();
        const root = document.documentElement;
        const outlines = new Set();
        function observeShrink() {
          if (!['in', 'reveal'].includes(root.dataset.pageWipe)) return;
          const { transform, borderRadius } = getComputedStyle(root, '::before');
          if (root.dataset.pageWipe === 'reveal' && transform !== 'none') {
            const matrix = new DOMMatrixReadOnly(transform);
            const scale = Math.hypot(matrix.a, matrix.b) / Number(root.style.getPropertyValue('--page-wipe-scale'));
            if (scale > 0.05 && scale < 0.95) {
              outlines.add(borderRadius);
              window.wipeOutlines = outlines.size;
            }
          }
          requestAnimationFrame(observeShrink);
        }
        requestAnimationFrame(observeShrink);
      });
    });
    for (const [reducedMotion, search, width] of [
      ['no-preference', '', 1440],
      ['no-preference', '?skip-native-wipe', 1440],
      ['reduce', '', 1440],
      ['no-preference', '', 390],
    ]) {
      await page.emulateMedia({ reducedMotion });
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`${origin}/verification-navigation-current/${search}`);
      await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
      if (reducedMotion !== 'reduce') {
        await page.waitForFunction(() => performance.getEntriesByType('resource')
          .some(entry => /\/_astro\/page-wipe\.[^/]+\.js$/.test(entry.name)));
      }
      const menu = width === 390 ? page.locator('.mobile-menu-content') : page.locator('.desktop-links');
      if (width === 390) {
        await page.locator('.mobile-menu > summary').click();
        await finishAnimations(menu);
      }
      const team = menu.locator('a[href="/providers/"]');
      const box = await team.boundingBox();
      const x = box.x + 4;
      const y = box.y + 4;
      delayIncomingBundle = search === '?skip-native-wipe';
      if (delayIncomingBundle) {
        assert.equal(await page.evaluate(() => 'onpagereveal' in window), false);
        await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
      }
      const root = page.locator('html');
      const background = await root.evaluate(element => getComputedStyle(element).backgroundColor);
      await page.mouse.click(x, y);
      if (reducedMotion !== 'reduce') {
        await expect(root).toHaveAttribute('data-page-wipe', 'out');
        assert.equal(await root.evaluate(element => getComputedStyle(element).backgroundColor), background);
      }
      if (width === 390) {
        await expect.poll(() => menu.evaluate(element => getComputedStyle(element, '::before').backgroundColor))
          .toBe('rgb(28, 94, 56)');
      }
      await page.waitForURL('**/providers/', { waitUntil: 'commit' });
      await page.waitForFunction(() => 'wipeOrigin' in window);
      if (reducedMotion === 'reduce') {
        assert.equal(await page.evaluate(() => window.wipeOrigin), null);
      } else {
        await page.waitForFunction(() => window.wipeOutlines > 2);
        if (search) assert.equal(await page.evaluate(() => window.wipeUsedNativeTransition), false);
        const point = await page.evaluate(() => window.wipeOrigin);
        assert.ok(Math.abs(point.x - x) < 2);
        assert.ok(Math.abs(point.y - y) < 2);
        const covers = await page.evaluate(() => [window.wipeOutgoingCover, window.wipeIncomingCover]);
        assert.deepEqual(covers, [['rgb(28, 94, 56)', 'none'], ['rgb(28, 94, 56)', 'none']]);
        await expect(page.locator('html')).not.toHaveAttribute('data-page-wipe');
        if (delayIncomingBundle) {
          assert.equal(await page.evaluate(() => performance.getEntriesByType('resource')
            .some(entry => /\/_astro\/page-wipe\.[^/]+\.js$/.test(entry.name))), false);
        }
      }
      delayIncomingBundle = false;
    }
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await browser?.close();
    await stop(server);
    await cms.close();
    await Promise.all(created.map(file => unlink(file)));
  }
});
