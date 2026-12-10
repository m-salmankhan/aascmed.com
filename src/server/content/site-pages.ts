// Reads website pages and navigation using the same content client as the fixed pages.
import type { JsonValue, MediaDescriptor, ProviderRecord } from "../../content/models.ts";
import { sitePagePath } from "../../content/urls.ts";
import { mapStrapiMedia, mapStrapiProvider } from "./mapping.ts";
import {
  createClient, isUnavailableContentType, readFirst,
  type ContentMode, type StrapiEntity,
} from "./strapi.ts";

export type SitePageBlock =
  | { kind: "heading"; text: string }
  | { kind: "rich-text"; text: JsonValue[] }
  | { kind: "columns"; left: JsonValue[]; right: JsonValue[] }
  | { kind: "image"; image: MediaDescriptor; caption?: string }
  | { kind: "gallery" | "carousel"; images: MediaDescriptor[] }
  | { kind: "team-profiles"; people: ProviderRecord[] };

const pagePopulate = {
  content: {
    on: {
      "generic.heading": { populate: "*" },
      "generic.rich-text": { populate: "*" },
      "generic.columns": { populate: "*" },
      "generic.image": { populate: { image: true } },
      "generic.gallery": { populate: { images: true } },
      "generic.carousel": { populate: { images: true } },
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
  switch (block.__component) {
    case "generic.heading":
      return typeof block.text === "string" && block.text.trim() ? { kind: "heading", text: block.text } : undefined;
    case "generic.rich-text":
      return { kind: "rich-text", text: textBlocks(block.text) };
    case "generic.columns":
      return { kind: "columns", left: textBlocks(block.left), right: textBlocks(block.right) };
    case "generic.image": {
      const image = mapStrapiMedia(block.image, origin);
      return image && { kind: "image", image, caption: typeof block.caption === "string" ? block.caption : undefined };
    }
    case "generic.gallery":
    case "generic.carousel":
      return {
        kind: block.__component === "generic.gallery" ? "gallery" : "carousel",
        images: objects(block.images).map((image) => mapStrapiMedia(image, origin)).filter((image) => image != null),
      };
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

export async function getSitePage(slug: string, mode: ContentMode) {
  if (!sitePagePath(slug)) return null;
  const client = createClient(mode);
  const item = await readFirst(client.collection("site-pages"), {
    status: mode,
    filters: { slug: { $eq: slug } },
    populate: pagePopulate,
  }).catch((error: unknown) => {
    if (isUnavailableContentType(error)) return null;
    throw error;
  });
  if (!item || typeof item.title !== "string" || !item.title.trim()) return null;
  const origin = new URL(client.baseURL).origin;
  return {
    title: item.title,
    description: typeof item.metaDescription === "string" ? item.metaDescription : "",
    blocks: objects(item.content)
      .map((block) => mapBlock(block, origin, mode))
      .filter((block) => block != null),
  };
}
