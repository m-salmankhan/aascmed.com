// Deterministic fixtures for Astro social-card rendering, caching and path safety.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { buildSocialCards, generateSocialCard } from '../../src/server/media/social-cards.ts';
test('shared social cards preserve paths, orientation, cache keys and remote-fetch boundaries', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'aasc-public-images-'));
  const publicDir = path.join(root, 'public');
  const cacheDir = path.join(root, 'cache');
  const sourcePath = path.join(root, 'cover.svg');
  const missingPath = path.join(root, 'missing.jpg');
  /** Create a small deterministic SVG fixture with the requested fill color.
   * @param {string} color CSS fill color used by the fixture rectangle.
   * @returns {string} SVG document source for image-generation fixtures.
   */
  const svg = (color) => {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><rect width="900" height="600" fill="${color}"/></svg>`;
  };
  try {
    await assert.rejects(
      buildSocialCards([], {
        publicDir,
        cacheDir: path.join(publicDir, 'unsafe-cache'),
      }),
      /cache must be outside the public output directory/,
    );
    await mkdir(publicDir, { recursive: true });
    await writeFile(sourcePath, svg('#e94b35'));
    await assert.rejects(
      buildSocialCards(
        [
          {
            kind: 'blog',
            slug: 'bad/../slug',
            title: 'Unsafe route',
          },
        ],
        { publicDir, cacheDir },
      ),
      /Invalid public image path/,
    );
    for (const unsafeSlug of [
      '../escape',
      'nested/../../escape',
      'encoded/%2f/escape',
      'query?value',
      'fragment#value',
      'empty//segment',
      'backslash\\segment',
    ]) {
      await assert.rejects(
        buildSocialCards(
          [{ kind: 'blog', slug: unsafeSlug, title: 'Unsafe route' }],
          {
            publicDir,
            cacheDir,
          },
        ),
        /Invalid public image path/,
        `unsafe slug segment is rejected: ${unsafeSlug}`,
      );
    }
    const entry = {
      kind: 'blog',
      slug: 'fixture-post',
      title: 'Fixture social card',
      backgroundImage: sourcePath,
    };
    const first = await buildSocialCards([entry], { publicDir, cacheDir });
    assert.equal(first[0].imagePath, '/og-images/blog/fixture-post-cover.jpg');
    assert.equal(first[0].wasCached, false);
    assert.deepEqual(
      await sharp(first[0].outputPath)
        .metadata()
        .then(({ width, height }) => [width, height]),
      [1200, 630],
    );
    const same = await buildSocialCards([entry], { publicDir, cacheDir });
    assert.equal(
      same[0].wasCached,
      true,
      'an unchanged image and title reuse the cached card',
    );
    const unicodeSlugCards = await buildSocialCards(
      [
        { kind: 'blog', slug: 'cafe', title: 'Cafe' },
        { kind: 'blog', slug: 'café', title: 'Café' },
      ],
      {
        publicDir: path.join(root, 'unicode-slug-public'),
        cacheDir: path.join(root, 'unicode-slug-cache'),
      },
    );
    assert.notEqual(
      unicodeSlugCards[0].imagePath,
      unicodeSlugCards[1].imagePath,
      'distinct shared-route-valid slugs keep distinct public image URLs',
    );
    assert.notEqual(
      unicodeSlugCards[0].outputPath,
      unicodeSlugCards[1].outputPath,
      'distinct shared-route-valid slugs do not overwrite one another',
    );
    await assert.rejects(
      buildSocialCards(
        [
          { kind: 'blog', slug: 'duplicate', title: 'First duplicate' },
          { kind: 'blog', slug: 'duplicate', title: 'Second duplicate' },
        ],
        {
          publicDir: path.join(root, 'duplicate-public'),
          cacheDir: path.join(root, 'duplicate-cache'),
        },
      ),
      /Duplicate public image output path/,
    );
    const streamedPublicDir = path.join(root, 'streamed-public');
    /** Supply the next card only after the preceding output exists, then repeat a path across an async boundary.
     * @yields {import('../../src/server/media/social-cards.ts').SocialCardEntry} One card input at a time.
     */
    async function* streamedEntries() {
      yield { kind: 'blog', slug: 'streamed', title: 'First streamed card' };
      assert.ok(
        await stat(
          path.join(streamedPublicDir, 'og-images/blog/streamed-default.jpg'),
        ),
      );
      yield { kind: 'blog', slug: 'streamed', title: 'Duplicate later card' };
    }
    await assert.rejects(
      buildSocialCards(streamedEntries(), {
        publicDir: streamedPublicDir,
        cacheDir: path.join(root, 'streamed-cache'),
      }),
      /Duplicate public image output path/,
      'streaming renders before pulling another input and retains collision detection across yields',
    );
    await writeFile(sourcePath, svg('#305de9'));
    const changed = await buildSocialCards([entry], { publicDir, cacheDir });
    assert.equal(
      changed[0].imagePath,
      first[0].imagePath,
      'media updates preserve the existing public URL',
    );
    assert.equal(
      changed[0].wasCached,
      false,
      'media bytes invalidate the card even at the same path',
    );
    const changedBytes = await readFile(changed[0].outputPath);
    const repeat = await buildSocialCards([entry], {
      publicDir: path.join(root, 'repeat-public'),
      cacheDir: path.join(root, 'repeat-cache'),
    });
    assert.deepEqual(
      await readFile(repeat[0].outputPath),
      changedBytes,
      'identical inputs produce byte-identical cards',
    );
    const missing = await buildSocialCards(
      [
        {
          kind: 'conditions',
          slug: 'missing-thumbnail',
          title: 'Available without a thumbnail',
          backgroundImage: missingPath,
        },
      ],
      { publicDir, cacheDir },
    );
    assert.equal(missing[0].wasCached, false);
    assert.deepEqual(
      await sharp(missing[0].outputPath)
        .metadata()
        .then(({ width, height }) => [width, height]),
      [1200, 630],
    );
    let mapboxCalledForMap = false;
    const clinic = {
      kind: 'clinics',
      slug: 'fixture-clinic',
      title: 'Fixture clinic',
      mapLocation: { latitude: 42.3, longitude: -71.1 },
    };
    const mapCard = await buildSocialCards(
      [clinic],
      {
        publicDir,
        cacheDir,
        fetch: async () => {
          mapboxCalledForMap = true;
          throw new Error('unexpected build-time map request');
        },
      },
    );
    assert.equal(
      mapboxCalledForMap,
      false,
      'clinic social cards use the branded fallback when no Mapbox token is configured',
    );
    assert.deepEqual(
      await sharp(mapCard[0].outputPath)
        .metadata()
        .then(({ width, height }) => [width, height]),
      [1200, 630],
    );
    const fallback = await readFile(mapCard[0].outputPath);
    const mapBytes = await sharp({
      create: { width: 2400, height: 1260, channels: 3, background: '#d0b479' },
    }).jpeg().toBuffer();
    const fetchedMaps = [];
    const [satellite] = await buildSocialCards([clinic], {
      publicDir,
      cacheDir,
      mapboxToken: 'fixture-token',
      fetch: async (url) => {
        fetchedMaps.push(new URL(url));
        return new Response(mapBytes);
      },
    });
    assert.equal(fetchedMaps.length, 1);
    assert.equal(fetchedMaps[0].origin, 'https://api.mapbox.com');
    assert.equal(fetchedMaps[0].pathname,
      '/styles/v1/mapbox/satellite-streets-v12/static/pin-l+1C5E38(-71.1,42.3)/-71.1,42.3,18/1200x630@2x');
    assert.equal(fetchedMaps[0].searchParams.get('access_token'), 'fixture-token');
    assert.equal(satellite.imagePath, mapCard[0].imagePath);
    assert.notDeepEqual(await readFile(satellite.outputPath), fallback);
    const mapFixturePath = path.join(root, 'satellite.jpg');
    await writeFile(mapFixturePath, mapBytes);
    const originalStyle = await generateSocialCard({
      title: clinic.title,
      backgroundImage: mapFixturePath,
      outputPath: path.join(root, 'original-style.jpg'),
    });
    assert.deepEqual(
      await readFile(satellite.outputPath),
      await readFile(originalStyle),
      'clinic satellite imagery uses the same overlay and crop as every original social card',
    );
    const [unavailable] = await buildSocialCards([clinic], {
      publicDir,
      cacheDir,
      mapboxToken: 'fixture-token',
      fetch: async () => new Response(null, { status: 503 }),
    });
    assert.deepEqual(await readFile(unavailable.outputPath), fallback);
    let arbitraryMapboxFetch = false;
    const arbitraryMapboxCard = await buildSocialCards(
      [
        {
          kind: 'clinics',
          slug: 'arbitrary-mapbox',
          title: 'Fallback',
          backgroundImage: 'https://api.mapbox.com/private-resource.png',
        },
      ],
      {
        publicDir,
        cacheDir,
        mapboxToken: 'fixture-token',
        allowedMediaOrigins: ['https://api.mapbox.com'],
        fetch: async () => {
          arbitraryMapboxFetch = true;
          throw new Error('unexpected fetch');
        },
      },
    );
    assert.equal(
      arbitraryMapboxFetch,
      false,
      'arbitrary Mapbox URLs are rejected even when its origin is allowlisted',
    );
    assert.equal(arbitraryMapboxCard[0].wasCached, false);
    const configuredOrigin = 'https://cms.example.test:8443';
    const fetchedOrigins = [];
    const configuredMedia = await buildSocialCards(
      [
        {
          kind: 'blog',
          slug: 'configured-origin',
          title: 'Configured CMS',
          backgroundImage: `${configuredOrigin}/cover.svg`,
        },
      ],
      {
        publicDir,
        cacheDir,
        allowedMediaOrigins: [configuredOrigin],
        fetch: async (input) => {
          fetchedOrigins.push(new URL(String(input)).origin);
          return new Response(await readFile(sourcePath));
        },
      },
    );
    assert.deepEqual(
      fetchedOrigins,
      [configuredOrigin],
      'configured HTTPS ports are accepted for social-card media',
    );
    assert.ok(await stat(configuredMedia[0].outputPath));
    let unconfiguredOriginFetched = false;
    await buildSocialCards(
      [
        {
          kind: 'blog',
          slug: 'other-origin',
          title: 'Unconfigured port',
          backgroundImage: 'https://cms.example.test:9443/cover.svg',
        },
      ],
      {
        publicDir,
        cacheDir,
        allowedMediaOrigins: [configuredOrigin],
        fetch: async () => {
          unconfiguredOriginFetched = true;
          return new Response(await readFile(sourcePath));
        },
      },
    );
    assert.equal(
      unconfiguredOriginFetched,
      false,
      'an unconfigured port must never be requested',
    );
    console.log(
      'Public image fixtures passed: deterministic social cards, caching, safe paths, and clinic satellite map handling.',
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
