import type { ProviderRecord } from "../../content/models";
import type { ProviderViewItem } from "../../components/providers/profile-list";
import { providerPath } from "../../content/urls";
import { createExcerpt } from "../../utils/strapi-excerpt";
import { getResponsiveMediaDescriptor } from "../content/astro-media";

export async function getProviderSummary(provider: ProviderRecord): Promise<ProviderViewItem> {
  return {
    slug: providerPath(provider.slug) || "/providers/",
    excerpt: provider.body ? createExcerpt(provider.body, 600) : "",
    name: provider.name,
    role: provider.role,
    profileType: provider.profileType,
    retired: provider.retirementNotice?.retired || false,
    image: provider.image && await getResponsiveMediaDescriptor(provider.image, { width: 600, aspectRatio: 1 }),
  };
}
