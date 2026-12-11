import type { ClinicRecord, ServiceUpdateRecord } from "./models";

/** Build a safe trailing-slash route.
 * @param family Route family segment, such as `blog`.
 * @param slug Untrusted content slug to place beneath the route family.
 * @returns `/<family>/<slug>/`, or null when the slug is absent or unsafe.
 */
function pathFor(family: string, slug: string | null | undefined): string | null {
  const segment = slug?.replace(/^\/+|\/+$/g, "");
  if (!segment || segment.split("/").some((part) => !part || part === "." || part === ".." || /[\u0000-\u0020\u007F?#\\%]/.test(part))) return null;
  return `/${family}/${segment}/`;
}

/** Validate a CMS calendar date value for its written calendar day.
 * @param date Content record's ISO-style date/date-time value (for example, `2026-12-12` or `2026-12-12T...`); its written calendar day is preserved for dated URLs.
 * @returns The zero-padded calendar year, month, and day from that value, or null when malformed or impossible.
 */
function civilDateParts(date: string): { year: string; month: string; day: string } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(date);
  if (!match) return null;
  const [, year, month, day] = match;
  if (date.includes("T") && !Number.isFinite(Date.parse(date))) return null;
  const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (parsed.getUTCFullYear() !== Number(year) || parsed.getUTCMonth() + 1 !== Number(month) || parsed.getUTCDate() !== Number(day)) {
    return null;
  }
  return { year, month, day };
}

// These paths already belong to fixed routes or public asset directories.
const reservedSitePageSlugs = new Set([
  "404", "500", "admin", "assets", "blog", "clinics", "conditions", "contact", "og-images", "privacy",
  "providers", "service-updates", "services",
]);

export function sitePagePath(slug: unknown): string | null {
  return typeof slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && !reservedSitePageSlugs.has(slug)
    ? `/${slug}/`
    : null;
}

/** Return the canonical blog route.
 * @param slug Blog record's URL slug, when available.
 * @returns `/blog/<slug>/`, or null for an absent or unsafe slug.
 */
export const blogPath = (slug: string | null | undefined): string | null => pathFor("blog", slug);
/** Return the canonical condition route.
 * @param slug Condition record's URL slug, when available.
 * @returns `/conditions/<slug>/`, or null for an absent or unsafe slug.
 */
export const conditionPath = (slug: string | null | undefined): string | null => pathFor("conditions", slug);
/** Return the canonical provider route.
 * @param slug Provider record's URL slug, when available.
 * @returns `/providers/<slug>/`, or null for an absent or unsafe slug.
 */
export const providerPath = (slug: string | null | undefined): string | null => pathFor("providers", slug);

/** Build a clinic route, falling back to a lowercase hyphenated clinic name.
 * @param clinic Clinic slug and nullable name.
 * @returns `/clinics/<slug>/`, or null if neither value yields a safe slug.
 */
export function clinicPath(clinic: Pick<ClinicRecord, "slug" | "clinicName">): string | null {
  const fallbackSlug = clinic.clinicName?.toLowerCase().replace(/\s+/g, "-");
  return pathFor("clinics", clinic.slug || fallbackSlug);
}

/** Build a dated service-update route from its stored calendar date and slug.
 * @param update Service-update slug and nullable date.
 * @returns A dated route, or null when either value is invalid or absent.
 */
export function serviceUpdatePath(update: Pick<ServiceUpdateRecord, "slug" | "date">): string | null {
  const basePath = pathFor("service-updates", update.slug);
  if (!basePath) return null;
  if (!update.date) return null;
  const date = civilDateParts(update.date);
  if (!date) return null;
  return `/service-updates/${date.year}/${date.month}/${basePath.slice("/service-updates/".length)}`;
}

/** Sort by ascending numeric order while preserving input order for ties.
 * @param records Content records in source order, with optional CMS display-order values.
 * @returns A newly sorted array; missing and null orders appear last.
 */
export function sortByOrder<T extends { order?: number | null }>(records: readonly T[]): T[] {
  return records.map((record, index) => ({ record, index }))
    .sort((a, b) => (a.record.order ?? Number.MAX_SAFE_INTEGER) - (b.record.order ?? Number.MAX_SAFE_INTEGER) || a.index - b.index)
    .map(({ record }) => record);
}

/** Sort newest valid date strings first while preserving input order for ties.
 * @param records Content records in source order, with optional CMS date/date-time values.
 * @returns A newly sorted array; absent and invalid dates appear last.
 */
export function sortByDateDescending<T extends { date?: string | null }>(records: readonly T[]): T[] {
  /** Convert date text to a sortable timestamp.
   * @param value Content record's date/date-time value, when present.
   * @returns A comparable date value, or a sentinel for missing or invalid dates.
   */
  const validTimestamp = (value: string | null | undefined): number => {
    if (!value || (/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value) && !civilDateParts(value))) return Number.NEGATIVE_INFINITY;
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? timestamp : Number.NEGATIVE_INFINITY;
  };
  return records.map((record, index) => ({ record, index }))
    .sort((a, b) => {
      const left = validTimestamp(a.record.date);
      const right = validTimestamp(b.record.date);
      return right - left || a.index - b.index;
    })
    .map(({ record }) => record);
}

/** Restrict editor-supplied links to local paths or HTTPS URLs without credentials. */
export function safeContentHref(input: unknown): string | undefined {
  if (typeof input !== "string" || /[\s\u0000-\u001f\u007f\\]/.test(input)) return;
  if (/^\/(?!\/)/.test(input)) return input;
  if (!input.startsWith("https://")) return;
  const url = URL.parse(input);
  if (url && !url.username && !url.password) return url.href;
}
