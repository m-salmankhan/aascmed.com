import type { MediaDescriptor } from "../../content/models";
import type { SitePageBlock } from "../content/site-pages";
import type { ContentMode } from "../content/strapi";
import { getResponsiveMediaDescriptor } from "../content/astro-media";
import { prepareInlineImages } from "../content/inline-images";
import { getProviderSummary } from "./provider-summary";

function prepareMedia(media: MediaDescriptor, width: number) {
  return media.mimeType?.startsWith("video/") ? media : getResponsiveMediaDescriptor(media, { width });
}

export async function preparePageBlocks(blocks: SitePageBlock[], mode: ContentMode) {
  return Promise.all(blocks.map(async (block) => {
    switch (block.kind) {
      case 'team-profiles':
        return { ...block, people: await Promise.all(block.people.map(getProviderSummary)) };
      case 'image':
        return { ...block, image: await getResponsiveMediaDescriptor(block.image, { width: 1200 }) };
      case 'gallery':
        return { ...block, images: await Promise.all(block.images.map((media) => prepareMedia(media, 600))) };
      case 'carousel':
        return { ...block, slides: await Promise.all(block.slides.map(async (slide) => ({
          ...slide, media: await prepareMedia(slide.media, 1200),
        }))) };
      default:
        await prepareInlineImages(block, mode, 1200);
        return block;
    }
  }));
}
