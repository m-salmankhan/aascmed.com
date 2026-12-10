import type { NavigationItem } from "../../components/header/navigation-config.mts";
import { sitePagePath } from "../../content/urls.ts";
import { createClient, isUnavailableContentType, readSingle, type ContentMode } from "./strapi.ts";

function safeNavigationHref(input: unknown): string | undefined {
  if (typeof input !== "string" || /[\s\u0000-\u001f\u007f\\]/.test(input)) return;
  if (/^\/(?!\/)/.test(input)) return input;
  if (!input.startsWith("https://")) return;
  const url = URL.parse(input);
  if (url && !url.username && !url.password) return url.href;
}

export async function getTopNavigation(mode: ContentMode): Promise<NavigationItem[] | undefined> {
  const client = createClient(mode);
  const menu = await readSingle(client.single("top-navigation"), {
    status: mode,
    populate: { links: { populate: { page: { fields: ["slug", "publishedAt"] } } } },
  }).catch((error: unknown) => {
    if (isUnavailableContentType(error)) return null;
    throw error;
  });
  if (!menu) return;
  const links = Array.isArray(menu.links) ? menu.links : [];
  const items = links.flatMap((link) => {
    if (!link || typeof link !== "object") return [];
    const { label, page, path } = link;
    if (typeof label !== "string" || !label.trim()) return [];
    if (page && typeof page === "object" && "slug" in page) {
      const href = sitePagePath(page.slug);
      return href && (mode === "draft" || ("publishedAt" in page && page.publishedAt))
        ? [{ label: label.trim(), href }]
        : [];
    }
    const href = safeNavigationHref(path);
    return href ? [{ label: label.trim(), href }] : [];
  });
  return items.length || links.length === 0 ? items : undefined;
}
