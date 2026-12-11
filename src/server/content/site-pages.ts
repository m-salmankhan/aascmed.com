// Reads website pages and navigation using the same content client as the fixed pages.
import type { JsonValue, MediaDescriptor, ProviderRecord } from "../../content/models.ts";
import { safeContentHref, sitePagePath } from "../../content/urls.ts";
import { mapStrapiMedia, mapStrapiProvider } from "./mapping.ts";
import {
  createClient, isUnavailableContentType, readFirst,
  type ContentMode, type StrapiEntity,
} from "./strapi.ts";

export interface CarouselSlide {
  media: MediaDescriptor;
  title?: string;
  text?: string;
  link?: { label: string; href: string };
}

export type SitePageBlock =
  | { kind: "rich-text"; text: JsonValue[] }
  | { kind: "section-header"; title: string; text: JsonValue[] }
  | { kind: "columns"; left: JsonValue[]; right: JsonValue[] }
  | { kind: "image"; image: MediaDescriptor; caption?: string }
  | { kind: "gallery"; images: MediaDescriptor[] }
  | { kind: "carousel"; slides: CarouselSlide[] }
  | { kind: "contact-booking-cta" }
  | { kind: "team-profiles"; people: ProviderRecord[] };

export const sharedPageBlockPopulate = {
  "generic.rich-text": { populate: "*" },
  "generic.section-header": { populate: "*" },
  "generic.columns": { populate: "*" },
  "generic.image": { populate: { image: true } },
  "generic.gallery": { populate: { images: true } },
  "generic.carousel": { populate: { images: true, slides: { populate: { media: true } } } },
  "generic.contact-booking-cta": { populate: "*" },
  "generic.team-profiles": {
    populate: {
      people: {
        populate: {
          name: true,
          image: true,
          retirementNotice: true,
          body: { on: { "generic.rich-text": { populate: "*" } } },
        },
      },
    },
  },
};

function objects(input: unknown): Record<string, unknown>[] {
  return Array.isArray(input)
    ? input.filter((item): item is Record<string, unknown> => item && typeof item === "object" && !Array.isArray(item))
    : [];
}

function textBlocks(input: unknown): JsonValue[] {
  return objects(input) as JsonValue[];
}

function mapBlock(block: Record<string, unknown>, origin: string, mode: ContentMode): SitePageBlock | undefined {
  switch (block.__component ?? block.strapi_component) {
    case "generic.contact-booking-cta":
      return { kind: "contact-booking-cta" };
    case "generic.rich-text":
      return { kind: "rich-text", text: textBlocks(block.text) };
    case "generic.section-header": {
      const title = typeof block.title === "string" ? block.title.trim() : "";
      return title ? { kind: "section-header", title, text: textBlocks(block.text) } : undefined;
    }
    case "generic.columns":
      return { kind: "columns", left: textBlocks(block.left), right: textBlocks(block.right) };
    case "generic.image": {
      const image = mapStrapiMedia(block.image, origin);
      return image && { kind: "image", image, caption: typeof block.caption === "string" ? block.caption : undefined };
    }
    case "generic.gallery":
      return {
        kind: "gallery",
        images: objects(block.images).map((image) => mapStrapiMedia(image, origin)).filter((image) => image != null),
      };
    case "generic.carousel": {
      const slides = objects(block.slides).flatMap((slide): CarouselSlide[] => {
        const media = mapStrapiMedia(slide.media, origin);
        if (!media) return [];
        const href = safeContentHref(slide.linkAddress);
        const label = typeof slide.linkLabel === "string" ? slide.linkLabel.trim() : "";
        return [{
          media,
          title: typeof slide.title === "string" ? slide.title.trim() : undefined,
          text: typeof slide.text === "string" ? slide.text.trim() : undefined,
          link: href && label ? { href, label } : undefined,
        }];
      });
      return {
        kind: "carousel",
        slides: slides.length ? slides : objects(block.images).flatMap((asset) => {
          const media = mapStrapiMedia(asset, origin);
          return media ? [{ media }] : [];
        }),
      };
    }
    case "generic.team-profiles":
      return {
        kind: "team-profiles",
        people: objects(block.people)
          .filter((person): person is StrapiEntity =>
            typeof person.documentId === "string" && (mode === "draft" || Boolean(person.publishedAt)))
          .map((person) => mapStrapiProvider(person, origin)),
      };
  }
}

export function mapSitePageBlocks(content: unknown, origin: string, mode: ContentMode) {
  return objects(content).map((block) => mapBlock(block, origin, mode)).filter((block) => block != null);
}

export async function getSitePage(slug: string, mode: ContentMode) {
  if (!sitePagePath(slug)) return null;
  const client = createClient(mode);
  const item = await readFirst(client.collection("site-pages"), {
    status: mode,
    filters: { slug: { $eq: slug } },
    populate: { content: { on: sharedPageBlockPopulate } },
  }).catch((error: unknown) => {
    if (isUnavailableContentType(error)) return null;
    throw error;
  });
  if (!item || typeof item.title !== "string" || !item.title.trim()) return null;
  const origin = new URL(client.baseURL).origin;
  return {
    title: item.title,
    description: typeof item.metaDescription === "string" ? item.metaDescription : "",
    blocks: mapSitePageBlocks(item.content, origin, mode),
  };
}
