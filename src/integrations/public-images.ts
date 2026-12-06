// Stages public social cards before Astro emits the configured site output.
import type { AstroIntegration } from 'astro';
import { copyFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PublishedCollections } from '../server/content/loaders.ts';
import { buildPublishedSocialCards } from '../server/content/public-images.ts';
import {
  buildSocialCards,
  PAGE_SOCIAL_CARD_HEADER,
  pageSocialCard,
  type SocialCardEntry,
} from '../server/media/social-cards.ts';

export interface PublicImagesIntegrationOptions {
  /** Create lazy published streams; the hook consumes only blogs, conditions and clinics. */
  loadPublishedCollections: () => Promise<PublishedCollections>;
  /** CMS/CDN origins shared with Astro image configuration, including custom ports. */
  allowedMediaOrigins?: string[];
  /** Public token used to request satellite imagery for clinic cards. */
  mapboxToken?: string;
  /** Brand title prefixed to clinic social-card titles. */
  siteTitle?: string;
  /** Optional private staging directory for generated public assets. */
  stagingDir?: string;
  /** Optional persistent private cache directory, outside public output. */
  cacheDir?: string;
}

/** Register the static lifecycle hooks that create and copy published social cards.
 * @param options Published collection loader, title and private staging/cache paths.
 * @returns Astro integration that prepares cards for static output; responsive media uses astro:assets at page render.
 */
export function publicImagesIntegration(
  options: PublicImagesIntegrationOptions,
): AstroIntegration {
  let isStaticBuild = false;
  let stagingPublicDir = '';
  let imageCacheDir = '';
  let generatedPaths: string[] = [];
  const pageCards = new Map<string, SocialCardEntry>();

  return {
    name: 'aasc-public-images',
    hooks: {
      /** Remember whether the current Astro command targets a static production build.
       * @param context Astro config lifecycle values used to identify build command and output mode.
       * @returns Promise<void> after storing the lifecycle flag.
       */
      'astro:config:setup': async ({ config, command, updateConfig }) => {
        isStaticBuild = command === 'build' && config.output === 'static';
        if (isStaticBuild) {
          updateConfig({ vite: { define: { 'import.meta.env.AASC_PRERENDER_CARDS': 'true' } } });
        }
      },
      /** Generate social cards from lazy published streams before prerendering begins.
       * @param context Astro build logger used to report the prepared card count.
       * @returns Promise<void> after generated cards are staged for Astro's output copy hook.
       */
      'astro:build:start': async ({ logger, setPrerenderer }) => {
        if (!isStaticBuild) {
          return;
        }
        generatedPaths = [];
        pageCards.clear();
        setPrerenderer((prerenderer) => {
          const render = prerenderer.render.bind(prerenderer);
          prerenderer.render = async (request, route) => {
            const response = await render(request, route);
            const card = response.headers.get(PAGE_SOCIAL_CARD_HEADER);
            if (card) {
              const pathname = new URL(request.url).pathname;
              const metadata = new URLSearchParams(card);
              const title = metadata.get('title');
              if (title) {
                pageCards.set(pathname, pageSocialCard(pathname, title, metadata.get('image') ?? undefined));
              }
              response.headers.delete(PAGE_SOCIAL_CARD_HEADER);
            }
            return response;
          };
          return prerenderer;
        });
        stagingPublicDir =
          options.stagingDir ||
          path.resolve(process.cwd(), '.astro', 'public-images');
        imageCacheDir =
          options.cacheDir ||
          path.resolve(process.cwd(), '.astro', 'public-image-cache');
        const collections = await options.loadPublishedCollections();
        const cards = await buildPublishedSocialCards(
          {
            blogs: collections.blogs,
            clinics: collections.clinics,
            conditions: collections.conditions,
          },
          {
            publicDir: stagingPublicDir,
            cacheDir: imageCacheDir,
            allowedMediaOrigins: options.allowedMediaOrigins,
            mapboxToken: options.mapboxToken,
            siteTitle: options.siteTitle,
          },
        );
        generatedPaths = [...new Set(cards.map(({ imagePath }) => imagePath))];
        const reused = cards.filter(({ wasCached }) => wasCached).length;
        logger.info(`Prepared ${cards.length} published social cards (${reused} reused, ${cards.length - reused} generated).`);
      },
      /** Copy staged social cards into static output after Astro has generated pages and assets.
       * @param context Astro output directory populated by the completed static build.
       * @returns Promise<void> after cards are copied or partial copies are removed on error.
       */
      'astro:build:done': async ({ dir }) => {
        if (!isStaticBuild) {
          return;
        }
        const copiedPaths: string[] = [];
        try {
          if (pageCards.size) {
            const cards = await buildSocialCards(pageCards.values(), {
              publicDir: stagingPublicDir,
              cacheDir: imageCacheDir,
              allowedMediaOrigins: options.allowedMediaOrigins,
            });
            generatedPaths.push(...cards.map(({ imagePath }) => imagePath));
          }
          const outputDir = fileURLToPath(dir);
          for (const imagePath of generatedPaths) {
            const relativePath = imagePath.replace(/^\/+/, '');
            const source = path.join(stagingPublicDir, relativePath);
            const destination = path.join(outputDir, relativePath);
            await mkdir(path.dirname(destination), { recursive: true });
            copiedPaths.push(destination);
            await copyFile(source, destination);
          }
        } catch (error) {
          for (const destination of copiedPaths) {
            await rm(destination, { force: true });
          }
          throw error;
        } finally {
          generatedPaths = [];
          pageCards.clear();
        }
      },
    },
  };
}
