// Shares Astro settings and environment-backed media origins between static and preview builds.
import type { AstroUserConfig } from 'astro';
import { loadEnv } from 'vite';
import react from '@astrojs/react';
import { generateNavigationMetrics } from './scripts/generate-navigation-metrics.mjs';

// Run before Vite resolves client modules, for dev, static and compiled SSR builds.
await generateNavigationMetrics();
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { publishedSitemap } from './src/integrations/sitemap.ts';

const repositoryRoot = fileURLToPath(new URL('./', import.meta.url));
const { values } = parseArgs({
  options: { mode: { type: 'string' } },
  strict: false,
  allowPositionals: true,
});
const mode =
  typeof values.mode === 'string' ? values.mode : process.env.NODE_ENV || 'development';
// Vite preserves existing process variables when loading the repository's env files.
Object.assign(process.env, loadEnv(mode, repositoryRoot, ''));

const cdnOrigins = (process.env.STRAPI_MEDIA_ORIGINS || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
for (const source of cdnOrigins) {
  const url = new URL(source);
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error(
      'STRAPI_MEDIA_ORIGINS requires origins without paths, queries or fragments',
    );
  }
}
const mediaSources = [process.env.STRAPI_API_URL, ...cdnOrigins];
const origins = new Set<string>();
for (const source of mediaSources) {
  if (!source?.trim()) {
    continue;
  }
  const url = new URL(source.trim());
  const localHttp =
    url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !localHttp) {
    throw new Error('Media origins require HTTPS, except HTTP loopback for local development');
  }
  if (url.username || url.password) {
    throw new Error('Media origins must not contain credentials');
  }
  origins.add(url.origin);
}
export const mediaOrigins = [...origins];

const config = {
  site: 'https://www.aascmed.com',
  trailingSlash: 'always',
  root: '.',
  srcDir: './src',
  publicDir: './static',
  integrations: [
    react(),
    publishedSitemap(),
    {
      name: 'aasc-preview-social-cards',
      hooks: {
        'astro:config:setup': ({ command, config, injectRoute, updateConfig }) => {
          if (command === 'dev' || config.output === 'server') {
            updateConfig({ vite: { define: { 'import.meta.env.AASC_PREVIEW_MEDIA_ORIGINS': JSON.stringify(mediaOrigins) } } });
            injectRoute({
              pattern: '/og-images/preview.jpg',
              entrypoint: './src/server/media/preview-social-card.ts',
              prerender: false,
            });
          }
        },
      },
    },
  ],
  image: {
    remotePatterns: mediaOrigins.map((origin) => {
      const url = new URL(origin);
      return {
        protocol: url.protocol.slice(0, -1),
        hostname: url.hostname,
        port: url.port,
        pathname: '/**',
      };
    }),
  },
  build: { format: 'directory' },
  vite: {
    envDir: repositoryRoot,
    resolve: { dedupe: ['react', 'react-dom', '@emotion/react'] },
    ssr: { external: ['react', 'react-dom', '@emotion/react'] },
  },
} satisfies AstroUserConfig;

export default config;
