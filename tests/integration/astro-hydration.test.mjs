// Checks real React hydration, navigation, notices and synthetic contact submissions in Astro output.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import { startFixtureCms, fixtureToken } from '../fixtures/astro-cms/server.mjs';
import { availablePort, command, build, ready, stop } from '../fixtures/astro-cms/process.mjs';
/** Navigate to actual server HTML and wait for every load-hydrated React island.
 * @param page Playwright browser page.
 * @param url Local Astro page URL.
 * @returns Initial server response after the page has hydrated successfully.
 */
async function openHydrated(page, url) {
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
  assert.equal(response.status(), 200, url);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0, { timeout: 15000 });
  return response;
}
/** Fill the fields shared by both contact forms, leaving email and clinic for the test. */
async function fillCommonContactFields(form) {
  await form.locator('input[name="subject"]').fill('Synthetic browser enquiry');
  await form.locator('input[name="fullname"]').fill('Example Test Person');
  await form.locator('input[name="phone"]').fill('555-0100');
  await form.locator('textarea[name="message"]').fill('Synthetic test data only.');
  await form.locator('input[name="new_patient"]').check();
  await form.locator('input[name="disclaimer"]').check();
}

function contactForm(page) {
  return page.locator('form').filter({ has: page.locator('input[name="subject"]') });
}

/** Submit a completed contact form to the fixture HTTP API. */
async function submitContact(page) {
  const response = page.waitForResponse(
    (item) =>
      new URL(item.url()).pathname === '/runtime/contact/' && item.request().method() === 'POST',
  );
  await contactForm(page).getByRole('button', { name: 'Send Message', exact: true }).click();
  return response;
}
test(
  'real Astro pages hydrate shared interactions without client errors or external form delivery',
  { timeout: 240000 },
  async () => {
    const cms = await startFixtureCms();
    cms.published['service-updates'][0].date = '2026-11-01T00:30:00.000Z';
    const env = {
      ...process.env,
      DEBUG: '',
      TZ: 'UTC',
      STRAPI_API_URL: cms.origin,
      STRAPI_TOKEN: fixtureToken,
      STRAPI_MEDIA_ORIGINS: cms.origin,
      ASTRO_CONTENT_MODE: 'published',
      PUBLIC_RUNTIME_API_BASE_URL: `${cms.origin}/runtime`,
      PUBLIC_MAPBOX_API_KEY: '',
    };
    let server;
    let staticServer;
    let browser;
    try {
      await build('astro.config.ts', env);
      await build('astro.config.ssr.ts', env);
      const port = await availablePort();
      const origin = `http://127.0.0.1:${port}`;
      server = command(['dist-ssr/server/entry.mjs'], {
        ...env,
        HOST: '127.0.0.1',
        PORT: String(port),
      });
      await ready(server, origin);
      const staticPort = await availablePort();
      const staticOrigin = `http://127.0.0.1:${staticPort}`;
      staticServer = command(['node_modules/astro/bin/astro.mjs', 'preview', '--host', '127.0.0.1', '--port', String(staticPort)], env);
      await ready(staticServer, staticOrigin);
      browser = await chromium.launch();
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        timezoneId: 'America/Chicago',
      });
      await context.route('**/*', (route) =>
        ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname)
          ? route.continue()
          : route.abort(),
      );
      const errors = [];
      context.on('page', (page) => {
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
          if (
            message.type() === 'error' &&
            /hydration|hydrating|did not match|server HTML|Minified React error #(418|423|425)/i.test(
              message.text(),
            )
          ) {
            errors.push(message.text());
          }
        });
      });
      const page = await context.newPage();
      assert.equal(
        await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
        'America/Chicago',
      );
      const datedResponse = await openHydrated(page, `${origin}/service-updates/2026/11/notice/`);
      assert.ok(
        (await datedResponse.text()).includes('1st November 2026'),
        'SSR retains the CMS calendar date',
      );
      await expect(page.getByText('1st November 2026', { exact: true })).toBeVisible();
      await expect(page.locator('a[href="/service-updates/2026/11/notice/"]')).toHaveAttribute(
        'aria-current',
        'page',
      );
      const share = page.getByRole('button', { name: 'More sharing options' });
      const copyLink = page.getByRole('button', { name: 'Copy page link' });
      const shareUrl = 'https://www.aascmed.com/service-updates/2026/11/notice/';
      await page.evaluate(() => {
        navigator.share = async ({ url }) => { document.body.dataset.sharedUrl = url; };
      });
      await share.press('Enter');
      await expect(page.locator('body')).toHaveAttribute('data-shared-url', shareUrl);
      await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
      await copyLink.click();
      await expect(page.getByText('Link copied.', { exact: true })).toBeVisible();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), shareUrl);
      await page.evaluate(() => {
        navigator.share = () => Promise.reject(new DOMException('Share cancelled', 'AbortError'));
      });
      await share.click();
      await expect(page.getByText('Link copied.', { exact: true })).toBeHidden();
      await page.evaluate(() => { navigator.share = undefined; });
      await share.click();
      await expect(page.getByText('Link copied.', { exact: true })).toBeVisible();
      await page.evaluate(() => {
        navigator.clipboard.writeText = () => Promise.reject(new Error('Clipboard unavailable'));
      });
      await copyLink.click();
      await expect(page.getByRole('textbox', { name: 'Page link' })).toHaveValue(shareUrl);
      await openHydrated(page, `${origin}/contact/`);
      const toggle = page.locator('.mobile-menu > summary');
      const nativeMenu = page.locator('.mobile-menu');
      await expect(nativeMenu).not.toHaveAttribute('open');
      await toggle.click();
      await expect(nativeMenu).toHaveAttribute('open', '');
      await page.locator('nav').getByRole('link', { name: 'Blog', exact: true }).click();
      await page.waitForURL('**/blog/');
      await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
      await expect(
        page.locator('.mobile-menu a[href="/blog/"]'),
      ).toHaveAttribute('aria-current', 'page');
      await openHydrated(page, `${origin}/contact/`);
      await toggle.click();
      await expect(nativeMenu).toHaveAttribute('open', '');
      await page.getByRole('button', { name: 'Close menu' }).click();
      await expect(nativeMenu).not.toHaveAttribute('open');
      const notice = page.locator('aside').filter({ hasText: 'PUBLISHED ANNOUNCEMENT' });
      await expect(notice).toBeVisible();
      await notice.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(notice).toHaveCount(0);
      assert.equal(
        await page.evaluate(() => sessionStorage.getItem('announcementDismissed')),
        'true',
      );
      await openHydrated(page, `${staticOrigin}/contact/`);
      assert.equal(await page.evaluate(() => typeof window.gtag), 'function', 'the real static document installs the tag bootstrap');
      const form = contactForm(page);
      const email = form.getByRole('textbox', { name: 'Email Address (required):', exact: true });
      const clinic = form.getByRole('combobox', { name: 'Preferred Location (required)', exact: true });
      const send = form.getByRole('button', { name: 'Send Message', exact: true });
      await fillCommonContactFields(form);
      await expect(clinic).toHaveValue('');
      await send.click();
      await expect(email).toBeFocused();
      await email.fill('example@example.com');
      await send.click();
      await expect(clinic).toBeFocused();
      assert.equal(cms.runtime.requests.length, 0, 'incomplete forms do not reach the API');
      await clinic.selectOption({ index: 1 });

      cms.runtime.mode = 'validation';
      assert.equal((await submitContact(page)).status(), 400);
      await expect(page.getByText('Fixture email was rejected', { exact: true })).toBeVisible();
      cms.runtime.mode = 'error';
      assert.equal((await submitContact(page)).status(), 503);
      await expect(page.getByText(/An unexpected error occurred/)).toBeVisible();
      cms.runtime.mode = 'success';
      assert.equal((await submitContact(page)).status(), 200);
      await expect(page.getByText(/Message successfully sent!/)).toBeVisible();
      const leads = await page.evaluate(() => window.dataLayer.filter(command => command[0] === 'event' && command[1] === 'generate_lead'));
      assert.equal(leads.length, 1);
      assert.equal(leads[0][0], 'event');
      assert.equal(leads[0][1], 'generate_lead');
      assert.equal(leads[0][2].new_customer, true);
      assert.equal(cms.runtime.requests.length, 3);
      const sent = cms.runtime.requests.at(-1);
      assert.equal(
        sent.authorization,
        undefined,
        'the CMS bearer token never enters contact submissions',
      );
      assert.equal(sent.body.full_name, 'Example Test Person');
      assert.equal(sent.body.newPatient, true);
      assert.equal(sent.body.disclaimer, true);
      assert.equal(sent.body.source_url, `${staticOrigin}/contact/`);
      // Check the clinic's native validation without initializing the third-party map.
      const clinicContext = await browser.newContext({ javaScriptEnabled: false });
      try {
        await clinicContext.route('**/*', (route) =>
          ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname)
            ? route.continue()
            : route.abort(),
        );
        const clinicPage = await clinicContext.newPage();
        const res = await clinicPage.goto(`${staticOrigin}/clinics/example-clinic/`);
        assert.equal(res.status(), 200);
        const fixedClinicForm = contactForm(clinicPage);
        const fixedClinic = fixedClinicForm.locator('input[type="hidden"][name="clinic"]');
        const fixedClinicEmail = fixedClinicForm.getByRole('textbox', { name: 'Email Address (required):', exact: true });
        await expect(fixedClinicForm).toBeVisible();
        await expect(fixedClinicForm.getByRole('combobox')).toHaveCount(0);
        await expect(fixedClinic).toHaveValue(/^PUBLISHED Clinic /);
        await fillCommonContactFields(fixedClinicForm);
        await fixedClinicForm.getByRole('button', { name: 'Send Message', exact: true }).click();
        await expect(fixedClinicEmail).toBeFocused();
        await fixedClinicEmail.fill('example@example.com');
        assert.equal(await fixedClinicForm.evaluate(form => form.checkValidity()), true);
        assert.equal(cms.runtime.requests.length, 3);
      } finally {
        await clinicContext.close();
      }

      await openHydrated(page, `${origin}/`);
      const dismissBooking = page.getByRole('button', { name: 'Dismiss', exact: true });
      const bookingScript = page.locator('script[src="https://offsiteschedule.zocdoc.com/plugin/embed"]');
      const bookOnline = page.getByRole('link', { name: 'Book online', exact: true });
      const bookingBubbleText = page.getByText(/See available appointment times/);
      await expect(bookingScript).toBeAttached();
      await expect(bookingBubbleText).toBeHidden();
      await expect(dismissBooking).toHaveCount(0);
      await expect(bookOnline).toBeVisible();
      await page.evaluate(() => scrollTo({ top: 650, behavior: 'instant' }));
      await expect(bookingBubbleText).toHaveCount(0);
      await page.setViewportSize({ width: 1280, height: 844 });
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await expect(dismissBooking).toBeVisible();
      await page.evaluate(() => scrollTo({ top: 650, behavior: 'instant' }));
      await expect(dismissBooking).toHaveCount(0);
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await expect(dismissBooking).toBeVisible();
      await dismissBooking.click();
      await expect(dismissBooking).toHaveCount(0);
      assert.equal(await page.evaluate(() => sessionStorage.getItem('bookingBubbleDismissed')), 'true');
      const reloaded = await page.reload();
      assert.doesNotMatch(await reloaded.text(), /See available appointment times/);
      await expect(bookingScript).toBeAttached();
      await expect(dismissBooking).toHaveCount(0);
      await expect(bookOnline).toBeVisible();
      await page.setViewportSize({ width: 390, height: 844 });
      const next = page.getByRole('button', { name: /^next$/i });
      await next.scrollIntoViewIfNeeded();
      const before = await page.locator('.carousel__slide--visible').innerText();
      await next.click();
      await expect
        .poll(() => page.locator('.carousel__slide--visible').innerText())
        .not.toBe(before);
      await page.getByRole('button', { name: /^back$/i }).click();
      await expect.poll(() => page.locator('.carousel__slide--visible').innerText()).toBe(before);
      await openHydrated(page, `${origin}/privacy/`);
      await expect(bookingScript).toBeAttached();
      await expect(dismissBooking).toHaveCount(0);
      await expect(bookOnline).toBeVisible();
      const storedContext = await browser.newContext();
      await storedContext.route('**/*', (route) =>
        ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname)
          ? route.continue()
          : route.abort(),
      );
      await storedContext.addInitScript(() =>
        sessionStorage.setItem('announcementDismissed', 'true'),
      );
      const storedPage = await storedContext.newPage();
      storedPage.on('pageerror', (error) => errors.push(error.message));
      storedPage.on('console', (message) => {
        if (
          message.type() === 'error' &&
          /hydration|hydrating|did not match|server HTML|Minified React error #(418|423|425)/i.test(
            message.text(),
          )
        ) {
          errors.push(message.text());
        }
      });
      const storedResponse = await openHydrated(storedPage, `${origin}/privacy/`);
      assert.ok(
        (await storedResponse.text()).includes('PUBLISHED ANNOUNCEMENT'),
        'the server renders a deterministic notice before client storage is read',
      );
      await expect(
        storedPage.locator('aside').filter({ hasText: 'PUBLISHED ANNOUNCEMENT' }),
      ).toHaveCount(0);
      await expect(storedPage.getByRole('button', { name: 'Dismiss', exact: true })).toBeVisible();
      assert.deepEqual(
        errors,
        [],
        'all pages and stored-dismissal hydration must remain error-free',
      );
      await storedContext.close();
      await context.close();
    } finally {
      await browser?.close();
      await stop(server);
      await stop(staticServer);
      await cms.close();
    }
  },
);
