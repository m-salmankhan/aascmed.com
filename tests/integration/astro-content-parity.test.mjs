// Exercises real Astro static/SSR pages against an isolated, mutable Strapi HTTP fixture.
import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { readFile, readdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import {
  astroRoot,
  availablePort,
  command,
  build,
  ready,
  stop,
} from '../fixtures/astro-cms/process.mjs';
import { startFixtureCms, fixtureToken, draftMarker } from '../fixtures/astro-cms/server.mjs';
const routes = [
  ['/', 'PUBLISHED GENERIC copy'],
  ['/blog/', 'PUBLISHED blog-archive'],
  ['/conditions/', 'PUBLISHED conditions-archive'],
  ['/providers/', 'PUBLISHED providers-page'],
  ['/clinics/', 'PUBLISHED clinics-archive'],
  ['/service-updates/', 'PUBLISHED service-update-page'],
  ['/contact/', 'PUBLISHED contact'],
  ['/privacy/', 'PUBLISHED privacy-policy'],
  ['/clinical-trials/', 'PUBLISHED Clinical Research Program'],
  ['/blog/article-1/', 'PUBLISHED BLOG_BODY_1'],
  ['/blog/article-2/', 'PUBLISHED BLOG_BODY_2'],
  ['/blog/article-3/', 'PUBLISHED BLOG_BODY_3'],
  ['/conditions/allergy/', 'PUBLISHED CONDITION_BODY'],
  ['/providers/doctor-example/', 'PUBLISHED PROVIDER_BODY'],
  ['/clinics/example-clinic/', 'PUBLISHED CLINIC_BODY'],
  ['/service-updates/2026/03/notice/', 'PUBLISHED UPDATE_BODY'],
];
/** Seed the generic page with every supported block and a relation to an unpublished profile. */
function addSitePages(cms) {
  const date = '2026-04-03T14:20:00.000Z';
  const text = (copy) => [{ type: 'paragraph', children: [{ type: 'text', text: copy }] }];
  for (const [state, prefix] of [[cms.published, 'PUBLISHED'], [cms.draft, draftMarker]]) {
    const blockImage = { ...state.providers[0].image, alternativeText: 'Program photo' };
    const galleryPhoto = { ...blockImage, alternativeText: 'Gallery photo', caption: 'The consultation room' };
    const secondPhoto = { ...blockImage, alternativeText: 'Second carousel photo' };
    const clip = { url: '/uploads/example-study.webm', mime: 'video/webm', alternativeText: 'Example study video' };
    const carousel = { __component: 'generic.carousel', slides: [
      { media: blockImage, title: 'What a visit looks like', text: 'Learn about the study.', linkLabel: 'Ask a question', linkAddress: '/contact/' },
      { media: secondPhoto, linkLabel: 'Unsafe link', linkAddress: '//other.example/' },
      { media: clip, title: 'About the research setting' },
    ] };
    const gallery = { __component: 'generic.gallery', images: [
      galleryPhoto, { ...blockImage, caption: 'Laboratory equipment' }, blockImage,
      { ...secondPhoto, alternativeText: 'Study setting' }, clip,
    ] };
    state.blogs[0].content.push(gallery, carousel);

    const person = {
      ...state.providers[0],
      documentId: 'research-profile',
      slug: 'research-director',
      publishedAt: date,
      profileType: 'Clinical Research',
      role: 'Director of Clinical Research',
      name: { fullName: `${prefix} Example Researcher`, qualificationAbbr: 'MPH' },
    };
    state.providers.push(person);
    state['site-pages'] = [{
      documentId: 'trial-page',
      slug: 'clinical-trials',
      title: 'Clinical Trials',
      metaDescription: 'Clinical research at Allergy, Asthma and Sinus Centers.',
      publishedAt: date,
      updatedAt: date,
      content: [
        { __component: 'generic.rich-text', text: [{ type: 'heading', level: 2, children: [{ type: 'text', text: `${prefix} Clinical Research Program` }] }] },
        { __component: 'generic.rich-text', text: text('Learn about our clinical research program.') },
        { __component: 'generic.columns', left: text('Our focus'), right: text('What to expect') },
        { __component: 'generic.image', image: blockImage, caption: 'Our research program' },
        { __component: 'generic.section-header', title: 'About the study', text: text('An introduction to the study.') },
        gallery,
        carousel,
        { __component: 'generic.team-profiles', people: [
          person,
          { ...person, documentId: 'unpublished-person', publishedAt: null, name: { fullName: `${draftMarker} Researcher` } },
        ] },
      ],
    }];
    state['top-navigation'] = {
      documentId: 'top-navigation',
      links: [
        { label: 'Patient Education', path: '/conditions/' },
        ...['Information for New Patients and Their Families', 'Our Team', 'Practice Locations', 'Patient Portal'].map(
          (label, index) => ({ label, path: `/example-link-${index}/` }),
        ),
        { label: 'Clinical Trials', page: state['site-pages'][0] },
        { label: 'Contact', path: '/contact/' },
        { label: `${draftMarker} Item`, page: { slug: 'draft-new', publishedAt: null } },
      ],
    };
  }
}

/** Check that an embedded image fits its content column on desktop and mobile without JavaScript.
 * @param page Browser displaying the synthetic article with its large inline image.
 * @returns After both viewport geometries have been verified.
 */
async function assertInlineImageFits(page) {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const fits = await page.getByRole('img', { name: 'Fixture inline image' }).evaluate((image) =>
      image.getBoundingClientRect().width <= image.closest('div').getBoundingClientRect().width + 1,
    );
    assert.ok(fits, `inline image fits its content column at ${width}px`);
  }
}

/** Scan every public build file for draft copy and server-only credentials.
 * @param directory Static output directory, traversed recursively.
 * @returns Nothing; any leaked marker or token fails with its public artifact path.
 */
async function assertPublicArtifacts(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await assertPublicArtifacts(file);
    } else {
      const bytes = await readFile(file);
      assert.equal(
        bytes.includes(Buffer.from(draftMarker)),
        false,
        `Draft content leaked into ${file}`,
      );
      assert.equal(
        bytes.includes(Buffer.from(fixtureToken)),
        false,
        `CMS token leaked into ${file}`,
      );
    }
  }
}
/** Check a generated document's metadata and every JSON-LD payload before hydration.
 * @param html Initial response HTML.
 * @param pathname Expected public canonical route.
 * @returns Parsed JSON-LD entries for page-family-specific assertions.
 */
function assertDocument(html, pathname) {
  assert.ok(html.includes(`href="https://www.aascmed.com${pathname}"`), `${pathname} canonical`);
  assert.ok(/<title>[^<]+<\/title>/.test(html), `${pathname} title`);
  assert.ok(html.includes('name="description"'), `${pathname} description`);
  const entries = [
    ...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
  ].map((match) => JSON.parse(match[1]));
  assert.equal(html.includes(fixtureToken), false, `${pathname} must not expose CMS credentials`);
  return entries;
}
test(
  'published Astro output and request-time drafts remain isolated across every page family',
  { timeout: 240000 },
  async () => {
    const cms = await startFixtureCms();
    addSitePages(cms);
    const env = {
      ...process.env,
      DEBUG: '',
      STRAPI_API_URL: cms.origin,
      STRAPI_TOKEN: fixtureToken,
      STRAPI_MEDIA_ORIGINS: cms.origin,
      ASTRO_CONTENT_MODE: 'draft',
      PUBLIC_MAPBOX_API_KEY: '',
      PUBLIC_RUNTIME_API_BASE_URL: 'https://example.com',
    };
    let staticServer;
    let previewServer;
    let browser;
    try {
      await build('astro.config.ts', env);
      assert.ok(cms.requests.length > 0);
      assert.ok(
        cms.requests.every(({ query }) => query.status === 'published'),
        'static build never requests saved drafts, even when preview is configured',
      );
      assert.ok(
        cms.requests.some(
          ({ pathname, query }) => pathname === '/api/blogs' && Number(query.pagination?.page) > 1,
        ),
        'actual static pages consume more than the first CMS page',
      );
      await assertPublicArtifacts(path.join(astroRoot, 'dist'));
      const sitemap = await readFile(path.join(astroRoot, 'dist/sitemap-0.xml'), 'utf8');
      for (const [pathname] of routes) {
        assert.ok(
          sitemap.includes(`https://www.aascmed.com${pathname}`),
          `${pathname} appears in the published sitemap`,
        );
      }
      assert.ok(!sitemap.includes('draft-new'));
      assert.ok(sitemap.includes('<lastmod>2026-04-03T14:20:00.000Z</lastmod>'));
      browser = await chromium.launch();
      const noJs = await browser.newContext({ javaScriptEnabled: false });
      await noJs.route('**/*', (route) => {
        const hostname = new URL(route.request().url()).hostname;
        return ['127.0.0.1', 'localhost'].includes(hostname) ? route.continue() : route.abort();
      });
      const page = await noJs.newPage();
      const staticPort = await availablePort();
      const staticOrigin = `http://127.0.0.1:${staticPort}`;
      staticServer = command(
        [
          'node_modules/astro/bin/astro.mjs',
          'preview',
          '--config',
          'astro.config.ts',
          '--host',
          '127.0.0.1',
          '--port',
          String(staticPort),
        ],
        env,
      );
      await ready(staticServer, staticOrigin);
      for (const pathname of ['/', '/providers/']) {
        const html = await (await fetch(`${staticOrigin}${pathname}`)).text();
        assert.ok(!html.includes('Example Researcher'), 'research profiles stay out of provider listings');
        assert.ok(html.includes('Example Doctor'), 'existing provider entries without a profile type stay visible');
      }
      for (const [pathname, marker] of routes) {
        const response = await page.goto(`${staticOrigin}${pathname}`, {
          waitUntil: 'domcontentloaded',
        });
        assert.equal(response.status(), 200, `${pathname} published status`);
        const html = await response.text();
        const jsonLd = assertDocument(html, pathname);
        assert.ok(
          (await page.locator('body').innerText()).includes(marker),
          `${pathname} meaningful content exists without JavaScript`,
        );
        assert.ok(
          (await page.getByRole('heading').count()) > 0,
          `${pathname} exposes structured headings`,
        );
        assert.ok(!html.includes(draftMarker));
        assert.ok(!html.includes('noindex, nofollow'), `${pathname} is indexable`);
        if (pathname === '/conditions/allergy/') {
          assert.ok(jsonLd.some((entry) => entry['@type'] === 'FAQPage'));
        }
        if (pathname === '/blog/article-1/') {
          assert.ok(html.includes('G-FIXTURE'), 'public articles retain enabled analytics');
        }
        if (pathname === '/blog/article-1/') {
          await assertInlineImageFits(page);
          const inline = page.getByRole('img', { name: 'Fixture inline image' });
          const src = await inline.getAttribute('src');
          assert.match(src, /^\/_astro\//, 'embedded CMS images are native local static assets');
          assert.ok((await inline.getAttribute('srcset')).includes('/_astro/'));
          assert.equal((await fetch(new URL(src, staticOrigin))).status, 200);
        }
        if (pathname === '/providers/doctor-example/') {
          const social = html.match(/property="og:image" content="([^"]+)"/)?.[1];
          assert.ok(social);
          assert.match(new URL(social).pathname, /^\/_astro\//, 'provider social metadata uses a local image');
          assert.equal((await fetch(new URL(new URL(social).pathname, staticOrigin))).status, 200);
        }
        if (pathname === '/clinics/example-clinic/') {
          const clinic = jsonLd.find((entry) => entry['@type'] === 'MedicalClinic');
          assert.ok(clinic);
          assert.equal(
            clinic.url,
            `https://www.aascmed.com${pathname}`,
            'clinic JSON-LD uses the actual explicit route',
          );
        }
      }
      assert.equal((await fetch(`${staticOrigin}/blog/draft-new/`)).status, 404);
      await page.goto(`${staticOrigin}/clinical-trials/`);
      const clinicalPage = page.getByRole('main');
      assert.deepEqual(await clinicalPage.getByRole('heading').allTextContents(), [
        'Clinical Trials', 'PUBLISHED Clinical Research Program', 'About the study', 'What a visit looks like', 'PUBLISHED Example Researcher ',
      ]);
      assert.equal(await clinicalPage.getByText('Director of Clinical Research').count(), 1);
      assert.equal(await clinicalPage.getByText('MPH', { exact: true }).count(), 1);
      assert.equal(await clinicalPage.getByText('Our research program', { exact: true }).count(), 1);
      assert.equal(await clinicalPage.getByRole('img', { name: 'Gallery photo' }).count(), 1);
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        const sectionWidth = await clinicalPage.getByRole('heading', { name: 'About the study' }).evaluate(heading =>
          heading.parentElement.getBoundingClientRect().width /
          heading.parentElement.parentElement.getBoundingClientRect().width);
        assert.ok(Math.abs(sectionWidth - (width === 390 ? 1 : 2 / 3)) < 0.01);
        const [left, right] = await Promise.all([
          clinicalPage.getByText('Our focus', { exact: true }).boundingBox(),
          clinicalPage.getByText('What to expect', { exact: true }).boundingBox(),
        ]);
        assert.ok(left && right);
        if (width === 390) assert.ok(right.y > left.y, 'columns stack on narrow displays');
        else assert.ok(right.x > left.x && right.y === left.y, 'columns share a row on wide displays');
      }
      const interactive = await browser.newPage();
      await interactive.goto(`${staticOrigin}/clinical-trials/`);
      await interactive.locator('astro-island[ssr]').waitFor({ state: 'detached' });
      const previous = interactive.getByRole('button', { name: 'Previous slide' });
      const next = interactive.getByRole('button', { name: 'Next slide' });
      assert.ok(await previous.isDisabled());
      const renderedCarousel = interactive.getByRole('group', { name: 'Media carousel' });
      const heroSlide = renderedCarousel.locator('[aria-roledescription="slide"]');
      assert.equal(await heroSlide.getByRole('link', { name: 'Ask a question' }).getAttribute('href'), '/contact/');
      const image = heroSlide.locator('img');
      assert.equal(await image.evaluate(el => getComputedStyle(el).objectFit), 'cover');
      const frameRatio = () => renderedCarousel.locator('[aria-roledescription="slide"]').evaluate(el => {
        const box = el.getBoundingClientRect();
        return box.width / box.height;
      });
      assert.ok(Math.abs((await frameRatio()) - 2) < 0.01);
      await next.focus();
      await next.press('Enter');
      await interactive.getByRole('img', { name: 'Second carousel photo' }).waitFor();
      assert.equal(await renderedCarousel.getByRole('link', { name: 'Unsafe link' }).count(), 0);
      await previous.press('Space');
      await interactive.getByText('Image 1 of 3', { exact: true }).waitFor();
      const secondDot = interactive.getByRole('button', { name: 'Show slide 2' });
      const dots = renderedCarousel.getByRole('group', { name: 'Choose a slide' });
      const slideBox = await heroSlide.boundingBox();
      const dotBox = await dots.boundingBox();
      assert.ok(slideBox && dotBox);
      const dotGap = slideBox.y + slideBox.height - dotBox.y - dotBox.height;
      const oneEm = await dots.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
      assert.ok(Math.abs(dotGap - oneEm) < 1, 'dots sit one em above the slide edge');
      assert.equal(await next.evaluate(el => getComputedStyle(el).backgroundColor), "rgba(0, 0, 0, 0)");
      await secondDot.click();
      await interactive.getByRole('img', { name: 'Second carousel photo' }).waitFor();
      assert.equal(await secondDot.getAttribute('aria-current'), 'true');
      await renderedCarousel.getByRole('button', { name: 'Show slide 3' }).click();
      const carouselVideo = renderedCarousel.locator('video[controls]');
      assert.equal(await carouselVideo.count(), 1);
      assert.ok(await carouselVideo.evaluate(video => video.paused));
      assert.ok(Math.abs((await frameRatio()) - 2) < 0.01);
      await interactive.setViewportSize({ width: 1920, height: 1080 });
      const gallery = interactive.getByRole('group', { name: 'Image gallery' });
      assert.equal(await gallery.locator('figure').evaluateAll((figures) => {
        const { right } = figures[0].parentElement.getBoundingClientRect();
        return figures.filter((figure) => figure.getBoundingClientRect().right <= right + 1).length;
      }), 4);
      assert.deepEqual(await gallery.locator('figcaption').allTextContents(), ['The consultation room', 'Laboratory equipment']);
      assert.equal(await gallery.locator('video[controls]').count(), 1);
      const galleryLeft = gallery.getByRole('button', { name: 'Scroll gallery left' });
      const galleryRight = gallery.getByRole('button', { name: 'Scroll gallery right' });
      assert.ok(await galleryLeft.isDisabled());
      await galleryRight.click();
      await gallery.locator('button[aria-label="Scroll gallery right"][aria-disabled="true"]').waitFor();
      await galleryLeft.click();
      await gallery.locator('button[aria-label="Scroll gallery left"][aria-disabled="true"]').waitFor();
      await interactive.setViewportSize({ width: 1280, height: 900 });
      const desktop = interactive.getByRole('navigation', { name: 'Main navigation' }).locator('.desktop-links');
      assert.equal(await desktop.getByRole('link', { name: 'Clinical Trials' }).getAttribute('aria-current'), 'page');
      assert.deepEqual((await desktop.getByRole('link').allTextContents()).slice(-2), ['Clinical Trials', 'Contact']);
      assert.equal(await interactive.locator('body').evaluate((body) => body.scrollWidth), 1280);
      await interactive.setViewportSize({ width: 390, height: 844 });
      assert.ok(Math.abs((await frameRatio()) - 0.8) < 0.01);
      await interactive.locator('summary').click();
      const mobile = interactive.getByRole('dialog', { name: 'Mobile menu' });
      await mobile.waitFor();
      assert.deepEqual((await mobile.getByRole('link').allTextContents()).slice(-2), ['Clinical Trials', 'Contact']);
      assert.equal(await mobile.getByRole('link', { name: 'Clinical Trials' }).getAttribute('href'), '/clinical-trials/');
      await interactive.keyboard.press('Escape');
      await mobile.waitFor({ state: 'hidden' });
      await interactive.goto(`${staticOrigin}/blog/article-1/`);
      await interactive.getByRole('group', { name: 'Image gallery' }).waitFor();
      await interactive.getByRole('group', { name: 'Media carousel' }).getByRole('link', { name: 'Ask a question' }).waitFor();
      await interactive.close();
      await stop(staticServer);
      staticServer = undefined;
      const beforeSsrBuild = cms.requests.length;
      await build('astro.config.ssr.ts', env);
      assert.ok(
        cms.requests.slice(beforeSsrBuild).every(({ query }) => query.status === 'published'),
        'SSR build-time sitemap also excludes saved drafts',
      );
      const port = await availablePort();
      const origin = `http://127.0.0.1:${port}`;
      previewServer = command(['dist-ssr/server/entry.mjs'], {
        ...env,
        HOST: '127.0.0.1',
        PORT: String(port),
      });
      await ready(previewServer, origin);
      for (const [pathname, publishedMarker] of routes) {
        const response = await page.goto(`${origin}${pathname}`, { waitUntil: 'domcontentloaded' });
        assert.equal(response.status(), 200, `${pathname} preview status`);
        const html = await response.text();
        assertDocument(html, pathname);
        assert.ok(
          (await page.locator('body').innerText()).includes(
            publishedMarker.replace('PUBLISHED', draftMarker),
          ),
          `${pathname} saved draft is server-rendered without JavaScript`,
        );
        if (pathname === '/blog/article-1/') {
          await assertInlineImageFits(page);
          const inline = page.getByRole('img', { name: 'Fixture inline image' });
          const src = await inline.getAttribute('src');
          assert.match(src, /^\/_image\/?\?/, 'preview uses the same native image service on demand');
          assert.equal((await fetch(new URL(src, origin))).status, 200);
        }
        if (pathname === '/clinical-trials/') {
          assert.equal(await page.getByRole('heading', { name: `${draftMarker} Researcher` }).count(), 1,
            'saved preview resolves selected draft-only profiles');
        }
        assert.match(response.headers()['cache-control'] || '', /no-store/);
        assert.match(response.headers()['x-robots-tag'] || '', /noindex/);
        assert.ok(html.includes('noindex, nofollow'));
        assert.ok(
          !/G-FIXTURE|GTM-FIXTURE|FIXTURE-PIXEL|googletagmanager\.com|facebook\.net/.test(html),
          `${pathname} suppresses tracking in preview`,
        );
      }
      cms.draft.providers.push({ documentId: 'incomplete-profile', slug: 'minimal-profile' });
      const incomplete = await fetch(`${origin}/providers/minimal-profile/`);
      assert.equal(incomplete.status, 200, 'saved drafts tolerate missing optional profile fields');
      assert.ok((await incomplete.text()).includes('<title>'));
      cms.draft.providers.pop();
      const completeHome = cms.draft['home-page'];
      cms.draft['home-page'] = { documentId: 'incomplete-home' };
      assert.equal((await fetch(origin)).status, 200, 'missing draft sections use public view defaults');
      cms.draft['home-page'] = completeHome;
      cms.unavailableResources.add('blogs');
      const unavailable = await fetch(`${origin}/blog/article-1/`);
      assert.equal(unavailable.status, 500, 'CMS failures do not masquerade as successful or missing pages');
      assert.ok(!(await unavailable.text()).includes(fixtureToken), 'CMS failure responses omit credentials');
      cms.unavailableResources.clear();
      cms.draft.blogs.push({
        ...structuredClone(cms.draft.blogs[0]),
        documentId: 'created-after-startup',
        slug: 'draft-new',
        title: `${draftMarker} Created after startup`,
        heading: `${draftMarker} Created after startup`,
      });
      assert.equal(
        (await fetch(`${origin}/blog/draft-new/`)).status,
        200,
        'new saved draft route exists without rebuilding',
      );
      cms.draft.blogs[0].heading = `${draftMarker} Edited after startup`;
      const edited = await fetch(`${origin}/blog/article-1/`);
      assert.ok(
        (await edited.text()).includes(`${draftMarker} Edited after startup`),
        'existing draft copy refreshes immediately without rebuilding',
      );
      const forcedPublished = await fetch(`${origin}/blog/article-1/?status=published`);
      assert.ok(
        (await forcedPublished.text()).includes(draftMarker),
        'browser query parameters do not override the preview deployment mode',
      );
      for (const pathname of [
        '/service-updates/2026/99/notice/',
        '/service-updates/2025/03/notice/',
        '/service-updates/invalid/notice/',
        '/blog/bad%3Fslug/',
      ]) {
        assert.equal(
          (await fetch(`${origin}${pathname}`)).status,
          404,
          `${pathname} rejects invalid path data while its source record still exists`,
        );
      }
      const families = [
        ['blogs', '/blog/', 'article-1'],
        ['conditions', '/conditions/', 'allergy'],
        ['providers', '/providers/', 'doctor-example'],
        ['clinics', '/clinics/', 'example-clinic'],
        ['service-updates', '/service-updates/2026/03/', 'notice'],
        ['site-pages', '/', 'clinical-trials'],
      ];
      for (const [resource, prefix, oldSlug] of families) {
        const record = cms.draft[resource][0];
        record.slug = `renamed-${oldSlug}`;
        assert.equal(
          (await fetch(`${origin}${prefix}${oldSlug}/`)).status,
          404,
          `${resource} old draft URL disappears immediately`,
        );
        const renamed = await fetch(`${origin}${prefix}${record.slug}/`);
        assert.equal(
          renamed.status,
          200,
          `${resource} renamed draft URL resolves without rebuilding`,
        );
        assert.ok((await renamed.text()).includes(draftMarker));
        cms.draft[resource].shift();
        assert.equal(
          (await fetch(`${origin}${prefix}${record.slug}/`)).status,
          404,
          `${resource} deleted draft disappears immediately`,
        );
      }
      for (const pathname of [
        '/blog/missing/',
        '/conditions/missing/',
        '/providers/missing/',
        '/clinics/missing/',
        '/service-updates/2026/99/notice/',
        '/service-updates/invalid/notice/',
        '/not-a-page/',
      ]) {
        assert.equal(
          (await fetch(`${origin}${pathname}`)).status,
          404,
          `${pathname} is a real 404`,
        );
      }
      const previewSitemap = await fetch(`${origin}/sitemap-0.xml`);
      assert.equal(previewSitemap.status, 200);
      const previewXml = await previewSitemap.text();
      assert.ok(!previewXml.includes('draft-new') && !previewXml.includes('renamed-'));
      assert.ok(
        previewXml.includes('/blog/article-1/'),
        'preview sitemap remains the published build artifact',
      );
      await assertPublicArtifacts(path.join(astroRoot, 'dist'));
      await stop(previewServer);
      const publishedPort = await availablePort();
      const publishedOrigin = `http://127.0.0.1:${publishedPort}`;
      previewServer = command(['dist-ssr/server/entry.mjs'], {
        ...env,
        ASTRO_CONTENT_MODE: 'published',
        HOST: '127.0.0.1',
        PORT: String(publishedPort),
      });
      await ready(previewServer, publishedOrigin);
      const publishedRequest = await fetch(
        `${publishedOrigin}/blog/article-1/?status=draft&draft=1`,
      );
      assert.equal(publishedRequest.status, 200);
      const publishedHtml = await publishedRequest.text();
      assert.ok(publishedHtml.includes('PUBLISHED BLOG_BODY_1'));
      assert.ok(
        !publishedHtml.includes(draftMarker),
        'browser input cannot unlock saved drafts on a published runtime',
      );
      assert.equal((await fetch(`${publishedOrigin}/blog/draft-new/?status=draft`)).status, 404);
    } finally {
      await browser?.close();
      await stop(staticServer);
      await stop(previewServer);
      await cms.close();
    }
  },
);
