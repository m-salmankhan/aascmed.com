// Supplies the shared site contexts and announcement around a React page tree.
import type { ReactNode } from 'react';
import AnnouncementBanner from './AnnouncementBanner';
import { CurrentPathProvider } from '../navigation/current-path';
import { PublicConfigProvider } from '../config/public-context';
import { SiteDataProvider } from '../data/site-data';
import type { NavigationItem } from "./header/navigation-config.mts";
import type { AnnouncementSettings } from '../content/models';
import { astroPublicConfig } from '../config/public';
import { siteSettings } from '../config/site';

/** Public request-specific context needed by a hydrated page. */
export interface PageContextProps {
  pathname: string;
  announcement: AnnouncementSettings | null;
  navigation?: readonly NavigationItem[];
}

/** A React child tree rendered inside the common site providers. */
interface ReactPageProps extends PageContextProps {
  children: ReactNode;
}

/** Render a page tree with the site's public contexts.
 * @param props Page children, current pathname and optional announcement.
 * @returns The children and optional banner inside the shared providers.
 */
export function ReactPage({ pathname, announcement, navigation, children }: ReactPageProps) {
  return (
    <PublicConfigProvider value={astroPublicConfig}>
      <SiteDataProvider value={{ siteSettings, navigation }}>
        <CurrentPathProvider path={pathname}>
          {announcement && <AnnouncementBanner announcement={announcement} />}
          {children}
        </CurrentPathProvider>
      </SiteDataProvider>
    </PublicConfigProvider>
  );
}
