import { useRef } from "react";
import { css } from "@emotion/react";
import { SiteLink } from "../../navigation/link";
import { stylesScreenReaderText } from "../../styles/accessibility";
import { HorizontalLogo, StackedLogo } from "../logo";
import { FaIcons, IconStyles } from "../font-awesome";
import { bounceTransition, colours } from "../../styles/theme";
import { useAnimatedNavigation } from "./use-animated-navigation";
import { useSiteData } from "../../data/site-data";
import { useSiteMetadata } from "../../hooks/useSiteMetadata";
import { navigationItems, navigationSizing, navigationToggle, type NavigationItem } from "./navigation-config.mts";
import { navigationRowWidthRem, navigationRightWidthRem, navigationItemWidthsRem, navigationToggleWidthRem } from "./generated-navigation-metrics.mts";

function NavigationLinks({ items, measured = false }: { items: readonly NavigationItem[]; measured?: boolean }) {
  return <>{items.map(({ href, label }, index) => <li key={`${href}:${index}`} style={measured ? { width: `${navigationItemWidthsRem[index]}rem` } : undefined}>
    {href.startsWith("https://")
      ? <a href={href} target="_BLANK" rel="noreferrer">{label}</a>
      : <SiteLink href={href} activeClassName="active">{label}</SiteLink>}
  </li>)}</>;
}

const stylesSkipToMain = css(stylesScreenReaderText, css`
  display: block;
  background-color: #fff;
  color: ${colours.brandPrimary};
  box-shadow: 0 0 1rem rgba(0, 0, 0, 0.5);
  border: 1px solid ${colours.brandPrimary};
  font-weight: bold;
  position: fixed;
  top: 0;
  left: 0;
  z-index: 1;
  &:focus {
    border: 0;
    clip-path: none;
    height: auto;
    margin: 0;
    overflow: visible;
    padding: 1rem;
    position: absolute;
    top: 0;
    left: 0;
    width: auto;
    word-wrap: normal;
    outline: none;
  }
`);

const stylesNavigation = css`
  container-type: inline-size;
  font-size: ${navigationSizing.fontSize}rem;
  line-height: 1.5;
  /* Match the unhinted font advances measured at build time at any root size. */
  text-rendering: geometricPrecision;

  nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: ${navigationSizing.headerGap}rem;
  }

  .brand {
    flex: 0 0 ${navigationSizing.logoWidth}rem;
    max-width: 100%;
    margin-inline: auto;
    text-align: center;
    svg { width: ${navigationSizing.logoWidth}rem; max-width: 100%; fill: #fff; transition: transform 1s ${bounceTransition}; }
    a:focus svg, a:active svg { transform: scale(0.8); }
    .stacked { display: block; height: 10rem; margin-inline: auto; }
    .horizontal { display: none; height: 5rem; }
    a:focus-visible { outline: 2px solid #fff; outline-offset: 4px; }
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.5rem ${navigationSizing.linkGap}rem;
    list-style: none;
    padding: 0;
    margin: 0;
    li {
      flex: 0 0 auto;
      width: max-content;
      max-width: 100%;
      margin: 0;
      font-weight: bold;
      letter-spacing: ${navigationSizing.letterSpacing}rem;
      overflow-wrap: anywhere;
    }
    a {
      display: inline-block;
      width: 100%;
      text-align: center;
      padding-block: 0.3125rem;
      border-bottom: 0.3125rem solid transparent;
      color: #fff;
      text-decoration: none;
      &.active, &.active:hover { border-bottom-color: #fff; }
      &:focus, &:hover, &:active {
        outline: none;
        color: ${colours.infoBlue};
        background: ${colours.infoYellow};
        border-bottom-color: ${colours.infoBlue};
      }
    }
  }

  .desktop-links { display: none; }
  .mobile-menu { width: 100%; line-height: 1.5625; }
  .mobile-menu-content {
    position: static;
    width: 100%;
    max-width: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;

    &:modal {
      position: fixed;
      inset: 0;
      height: 100%;
      max-height: none;
      overflow: auto;
      overscroll-behavior: contain;
      padding: max(1.25rem, env(safe-area-inset-top)) max(1.5rem, env(safe-area-inset-right))
        max(1.25rem, env(safe-area-inset-bottom)) max(1.5rem, env(safe-area-inset-left));
      background: rgba(9, 25, 19, 0.84);
      color: #fff;
      backdrop-filter: blur(12px);
      &::backdrop { background: transparent; }
      .mobile-menu-bar { display: flex; }
      ul { gap: 0; justify-content: stretch; }
      li { border-top: 1px solid rgba(255, 255, 255, 0.2); }
      li:last-child { border-bottom: 1px solid rgba(255, 255, 255, 0.2); }
      a { width: 100%; text-align: start; padding: 0.75rem 0.25rem; font-size: 1.125rem; }
    }
  }
  .mobile-menu-panel { max-width: 32rem; margin-inline: auto; }
  .mobile-menu-bar {
    display: none;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 1.5rem;
    > svg { width: 10rem; height: 3rem; min-width: 0; fill: currentColor; }
    button {
      display: grid;
      flex: 0 0 auto;
      place-items: center;
      width: 2.75rem;
      height: 2.75rem;
      border: 1px solid rgba(255, 255, 255, 0.45);
      border-radius: 50%;
      background: transparent;
      color: inherit;
      cursor: pointer;
      svg { width: 1rem; height: 1rem; fill: currentColor; }
      &:hover { background: rgba(255, 255, 255, 0.15); }
      &:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
    }
  }
  .mobile-menu ul { display: grid; gap: 0.25rem; margin: 0; text-align: center; }
  .mobile-menu li {
    display: flex;
    justify-content: center;
    width: auto;
  }
  .mobile-menu a {
    width: auto;
    min-width: 0;
    max-width: 100%;
    padding-block: 0.5rem;
    vertical-align: middle;
    &:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
  }
  summary {
    list-style: none;
    cursor: pointer;
    width: ${navigationToggleWidthRem}rem;
    max-width: 100%;
    white-space: nowrap;
    margin: 0.5rem auto;
    padding: 0.625rem ${navigationToggle.padding}rem;
    font-weight: bold;
    text-transform: uppercase;
    color: #fff;
    svg { width: ${navigationToggle.iconWidth}rem; height: ${navigationToggle.iconWidth}rem; fill: currentColor; vertical-align: middle; margin-right: ${navigationToggle.iconGap}rem; transition: transform 0.5s ease-in-out; }
    &:focus {
      background: #fff;
      color: ${colours.brandPrimary};
      svg { transform: rotate(180deg); }
    }
    &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  }
  summary::-webkit-details-marker { display: none; }
  @media (prefers-reduced-motion: reduce) {
    .brand svg, summary svg { transition: none; }
  }

  @container (width < ${navigationRowWidthRem}rem) {
    nav { row-gap: 1rem; }
    .brand .stacked { height: 8rem; }
  }

  /* Both sides of this boundary use the same generated width. No hydration
     state or font-load handler can choose a different initial layout. */
  @container (min-width: ${navigationRowWidthRem}rem) {
    .desktop-links {
      display: flex;
      flex: 0 0 auto;
      width: ${navigationRowWidthRem}rem;
      max-width: 100%;
      margin-inline: auto;
    }
    .mobile-menu { display: none; }
  }

  &[data-managed] .desktop-links { width: max-content; }

  /* Keep spare space between the tight logo and menu wrappers. When the row
     cannot fit, their auto margins center each wrapper on its own flex line. */
  @container (min-width: ${navigationRightWidthRem}rem) {
    nav { justify-content: space-between; }
    .brand, .desktop-links { margin-inline: 0; }
    .brand {
      .stacked { display: none; }
      .horizontal { display: inline-block; vertical-align: middle; }
    }
  }
`;

interface NavigationProps {
  frontPage: boolean;
  className?: string;
}

/** Render responsive navigation with a native disclosure fallback and a mobile dialog.
 */
export function Navigation({ frontPage, className }: NavigationProps) {
  const { title } = useSiteMetadata();
  const { navigation } = useSiteData();
  const items = navigation ?? navigationItems;
  const hasMenu = items.length > 0;
  const navRef = useRef<HTMLElement>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const desktopRef = useRef<HTMLUListElement>(null);

  useAnimatedNavigation(navRef, detailsRef, desktopRef);

  return <div css={stylesNavigation} className={className} data-managed={navigation ? "" : undefined}>
    <a css={stylesSkipToMain} href="#main">Skip to main content</a>
    <nav ref={navRef} aria-label="Main navigation">
      <div className="brand"><SiteLink href="/">
        <HorizontalLogo className="horizontal" />
        <StackedLogo className="stacked" />
        {frontPage ? <h1 css={stylesScreenReaderText}>{title}</h1> : <span css={stylesScreenReaderText}>{title}</span>}
      </SiteLink></div>
      {hasMenu && <>
      <ul ref={desktopRef} className="desktop-links"><NavigationLinks items={items} measured={!navigation} /></ul>
      <details ref={detailsRef} className="mobile-menu" suppressHydrationWarning>
        <summary><FaIcons iconStyle={IconStyles.SOLID} icon="bars" />{navigationToggle.label}</summary>
        <dialog open className="mobile-menu-content" aria-label="Mobile menu">
          <div className="mobile-menu-panel">
            <div className="mobile-menu-bar">
              <HorizontalLogo aria-hidden="true" />
              <button type="button" aria-label="Close menu"><FaIcons iconStyle={IconStyles.SOLID} icon="xmark" /></button>
            </div>
            <ul><NavigationLinks items={items} /></ul>
          </div>
        </dialog>
      </details>
      </>}
    </nav>
  </div>;
}
