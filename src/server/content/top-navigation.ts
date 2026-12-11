import type { NavigationItem } from "../../components/header/navigation-config.mts";
import { safeContentHref, sitePagePath } from "../../content/urls.ts";
import { createClient, isUnavailableContentType, readSingle, type ContentMode } from "./strapi.ts";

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
    const href = safeContentHref(path);
    return href ? [{ label: label.trim(), href }] : [];
  });
  return items.length || links.length === 0 ? items : undefined;
}
