import type { MediaDescriptor, ProviderRecord } from "../../content/models";
import { Image } from "../media/image";
import { ProviderArchive } from "./providers-archive";

export interface ProviderViewItem {
  slug: string;
  name?: ProviderRecord["name"];
  role?: string;
  profileType?: ProviderRecord["profileType"];
  retired: boolean;
  image?: MediaDescriptor;
  excerpt: string;
}

export function ProviderProfileList({ providers }: { providers: ProviderViewItem[] }) {
  return <ProviderArchive providers={providers.map((provider) => {
    const fullName = provider.name?.fullName || "";
    const title = provider.name?.honorific !== "None" ? provider.name?.honorific : "";
    return {
      slug: provider.slug,
      excerpt: provider.excerpt,
      name: { fullName, title, degree: provider.name?.qualificationAbbr },
      role: provider.role,
      profileType: provider.profileType,
      retired: provider.retired,
      image: provider.image ? <Image image={provider.image} alt="" /> : undefined,
    };
  })} />;
}
