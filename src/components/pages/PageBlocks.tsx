import { useEffect, useRef, useState } from "react";
import { css } from "@emotion/react";
import type { MediaDescriptor } from "../../content/models";
import type { CarouselSlide, SitePageBlock } from "../../server/content/site-pages";
import { colours, gridSpacing, thumbnailOverlayGradient } from "../../styles/theme";
import { H2, SectionHeader } from "../headings";
import { Image } from "../media/image";
import { StrapiBlocksRenderer } from "../strapi/blocks-renderer";
import { ProviderProfileList, type ProviderViewItem } from "../providers/profile-list";
import { FaIcons, IconStyles } from "../font-awesome";

import { ContactBanner } from "../posts/shortcode-components";
import { stylesButton } from "../buttons";

export type PreparedPageBlock = Exclude<SitePageBlock, { kind: "team-profiles" }> |
  { kind: "team-profiles"; people: ProviderViewItem[] };

const stylesBlockList = css`
  overflow-wrap: anywhere;
  > * + * { margin-block-start: ${gridSpacing}rem; }
  figure { margin-inline: 0; }
  img { display: block; max-width: 100%; height: auto; }
  figcaption { margin-block-start: 0.5rem; }
`;

const stylesColumns = css`
  display: grid;
  gap: ${gridSpacing}rem;
  @media (min-width: 48rem) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
`;

const stylesMediaArrows = css`
  position: relative;

  button {
    position: absolute;
    inset-block-start: 50%;
    transform: translateY(-50%);
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    border: 0;
    border-radius: 50%;
    background: ${colours.darkGreen};
    color: #fff;
    box-shadow: 0 2px 8px #0003;
    cursor: pointer;
  }

  svg { width: 0.875rem; height: 0.875rem; fill: currentColor; }

  button:first-of-type { inset-inline-start: clamp(0.5rem, 2vw, 1rem); }
  button:last-of-type { inset-inline-end: clamp(0.5rem, 2vw, 1rem); }
  button:hover:not([aria-disabled="true"]) { background: ${colours.brandPrimary}; }
  button[aria-disabled="true"] { background: #fff; color: #626c65; cursor: default; }
  button:focus-visible { background: ${colours.infoYellow}; color: ${colours.infoBlue}; outline: 2px solid currentColor; outline-offset: -4px; }
`;

const stylesCarouselFrame = css`
  aspect-ratio: 3 / 2;

  @media (min-width: 64rem) { aspect-ratio: 2 / 1; }
  @container (max-width: 36rem) { aspect-ratio: 4 / 5; }

  && > button {
    z-index: 2;
    border-radius: 0;
    box-shadow: none;
    background: transparent;
    color: #fff;
  }

  && > button:hover:not([aria-disabled="true"]) { background: transparent; }
  && > button[aria-disabled="true"] { color: #ffffff80; }
  && > button:focus-visible { background: transparent; color: ${colours.infoYellow}; }
  > button svg { width: 1.25rem; height: 1.25rem; filter: drop-shadow(0 1px 3px #000); }

  [aria-roledescription="slide"] {
    position: absolute;
    inset: 0;
    background: ${colours.darkGreen};
    border-radius: 0.75rem;
    overflow: hidden;
  }

  [aria-roledescription="slide"] :is(img, video) {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;

const stylesSlideOverlay = css`
  --tint-fade: linear-gradient(to top right, black 30%, #000b 50%, transparent 78%);
  --blur-fade: linear-gradient(to top right, black 17%, #0006 39%, transparent 64%);

  @container (max-width: 36rem) {
    --tint-fade: linear-gradient(to top, black 42%, #000e 63%, transparent 91%);
    --blur-fade: linear-gradient(to top, black 20%, #0006 53%, transparent 78%);
  }

  &::before, &::after {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  &::before {
    backdrop-filter: blur(10px);
    mask-image: var(--blur-fade);

    @media (min-width: 64rem) {
      backdrop-filter: blur(64px) brightness(0.58);
      mask-image: linear-gradient(to top right, black 40%, #000d 55%, transparent 80%),
        linear-gradient(to top, black 37%, transparent 68%);
      mask-composite: intersect;
    }
  }

  &::after {
    background: ${thumbnailOverlayGradient};
    mask-image: var(--tint-fade);

    @supports (backdrop-filter: blur(1px)) {
      @media (min-width: 64rem) { opacity: 0.55; }
    }
  }
`;

const stylesSlideCopy = css`
  position: absolute;
  inset: auto 0 var(--video-controls) 0;
  max-block-size: calc(100% - var(--video-controls));
  overflow: auto;
  --copy-top-padding: clamp(2rem, 6cqi, 5rem);
  padding: var(--copy-top-padding) clamp(3.5rem, 7cqi, 6rem)
    calc(clamp(1.5rem, 5cqi, 4rem) + var(--slide-dots-space));
  z-index: 1;
  color: #fff;
  pointer-events: none;

  h2 {
    margin: 0;
    font-size: clamp(1.45rem, 4.3cqi, 3.25rem);
    line-height: 1.1;
    color: inherit;
    text-wrap: balance;
  }

  p { margin: 0.75rem 0 0; white-space: pre-line; }
  > div { position: relative; max-width: 38rem; pointer-events: auto; }

  a {
    margin-block-start: 1rem;
    background: #fff;
    color: ${colours.darkGreen};
    border: 2px solid transparent;
  }

  a:hover { background: ${colours.lightGreen}; }
  a:focus-visible {
    background: ${colours.infoYellow};
    color: ${colours.infoBlue};
    outline: 2px solid currentColor;
    outline-offset: -4px;
  }
`;

const stylesGalleryTrack = css`
  position: relative;
  display: flex;
  gap: 1rem;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;

  @media (prefers-reduced-motion: no-preference) { scroll-behavior: smooth; }

  > figure {
    flex: 0 0 clamp(56%, 33rem, 85%);
    min-width: 0;
    margin: 0;
    scroll-snap-align: start;

    @container (min-width: 48rem) { flex-basis: calc((100% - 1rem) / 2); }
    @container (min-width: 64rem) { flex-basis: calc((100% - 3rem) / 4); }
  }

  figure > div {
    aspect-ratio: 3 / 2;
    border-radius: 0.75rem;
    overflow: hidden;
  }

  img, video { display: block; width: 100%; height: 100%; }
`;

function PageMedia({ media, fit }: { media: MediaDescriptor; fit: "cover" | "contain" }) {
  return media.mimeType?.startsWith("video/")
    ? <video controls playsInline preload="metadata" src={media.src} aria-label={media.alt || "Video"}
        css={{ objectFit: "contain", background: "#000" }} />
    : <Image image={media} fit={fit} />;
}

function ImageGallery({ images }: { images: MediaDescriptor[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: images.length <= 1 });

  function updateEdges() {
    const row = track.current;
    if (!row) return;
    const start = row.scrollLeft <= 1;
    const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
    setEdges((current) => current.start === start && current.end === end ? current : { start, end });
  }

  useEffect(() => {
    const row = track.current;
    if (!row) return;
    updateEdges();
    const observer = new ResizeObserver(updateEdges);
    observer.observe(row);
    return () => observer.disconnect();
  }, []);

  function scroll(direction: -1 | 1) {
    const row = track.current;
    const second = row?.children[1] as HTMLElement | undefined;
    if (row && second) row.scrollBy({ left: direction * second.offsetLeft });
  }

  if (!images.length) return null;
  const photos = images.map((image, index) => <figure key={index}>
    <div><PageMedia media={image} fit="cover" /></div>
    {image.caption && <figcaption>{image.caption}</figcaption>}
  </figure>);

  return <div css={[stylesMediaArrows, { containerType: "inline-size" }]} role="group" aria-label="Image gallery">
    <div ref={track} css={stylesGalleryTrack} onScroll={updateEdges}>
      {photos}
    </div>
    {!(edges.start && edges.end) && <>
      <button type="button" aria-label="Scroll gallery left" aria-disabled={edges.start} onClick={() => scroll(-1)}>
        <FaIcons iconStyle={IconStyles.SOLID} icon="chevron-left" />
      </button>
      <button type="button" aria-label="Scroll gallery right" aria-disabled={edges.end} onClick={() => scroll(1)}>
        <FaIcons iconStyle={IconStyles.SOLID} icon="chevron-right" />
      </button>
    </>}
  </div>;
}

const stylesCarouselDots = css`
  position: absolute;
  z-index: 2;
  inset-block-end: calc(var(--video-controls) + 0.25rem);
  inset-inline-start: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  width: max-content;
  max-width: calc(100% - 1.5rem);
  background: #002513c9;
  border-radius: 1.375rem;

  button {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: #fff;
    cursor: pointer;
  }

  button::before {
    content: "";
    box-sizing: border-box;
    width: 0.625rem;
    height: 0.625rem;
    border: 1px solid currentColor;
    border-radius: 50%;
  }

  button[aria-current="true"]::before { background: currentColor; }
  button:hover { background: #ffffff26; }
  button:focus-visible { outline: 2px solid ${colours.infoYellow}; outline-offset: -3px; }
`;

const stylesSlideStatus = css`
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
  overflow: hidden;
  white-space: nowrap;
`;

function ImageCarousel({ slides }: { slides: CarouselSlide[] }) {
  const [active, setActive] = useState(0);
  if (!slides.length) return null;
  const slide = slides[active];
  const multiple = slides.length > 1;
  const hasCopy = Boolean(slide.title || slide.text || slide.link);
  const video = slide.media.mimeType?.startsWith("video/");
  const videoControls = video ? "3rem" : "0rem";
  const status = `${video ? "Video" : "Image"} ${active + 1} of ${slides.length}`;

  return <div css={{ containerType: "inline-size", position: "relative" }} style={{
    "--video-controls": videoControls,
    "--slide-dots-space": multiple ? "2.75rem" : "0rem",
  } as React.CSSProperties} role="group" aria-roledescription="carousel" aria-label="Media carousel">
    <div css={[stylesMediaArrows, stylesCarouselFrame]}>
      <div role="group" aria-roledescription="slide" aria-label={`${active + 1} of ${slides.length}`}
        css={hasCopy && [stylesSlideOverlay, video && css`&::before, &::after { bottom: 3rem; }`]}>
        <PageMedia key={active} media={slide.media} fit="cover" />
        {hasCopy && <div css={stylesSlideCopy}>
          <div>
            {slide.title && <H2>{slide.title}</H2>}
            {slide.text && <p>{slide.text}</p>}
            {slide.link && <a css={stylesButton} href={slide.link.href}>{slide.link.label}</a>}
          </div>
        </div>}
      </div>
      {multiple && <>
        <button type="button" aria-label="Previous slide" aria-disabled={active === 0}
          onClick={() => setActive(Math.max(0, active - 1))}>
          <FaIcons iconStyle={IconStyles.SOLID} icon="chevron-left" />
        </button>
        <button type="button" aria-label="Next slide" aria-disabled={active === slides.length - 1}
          onClick={() => setActive(Math.min(slides.length - 1, active + 1))}>
          <FaIcons iconStyle={IconStyles.SOLID} icon="chevron-right" />
        </button>
      </>}
    </div>
    {multiple && <div css={stylesCarouselDots} role="group" aria-label="Choose a slide">
      {slides.map((_, index) => <button key={index} type="button"
        aria-label={`Show slide ${index + 1}`} aria-current={active === index ? "true" : undefined}
        onClick={() => setActive(index)} />)}
    </div>}
    <span css={stylesSlideStatus} aria-live="polite" aria-atomic="true">{status}</span>
  </div>;
}

function RenderBlock({ block, minimumHeadingLevel }: { block: PreparedPageBlock; minimumHeadingLevel: 1 | 2 }) {
  switch (block.kind) {
    case "rich-text": return <StrapiBlocksRenderer content={block.text} minimumHeadingLevel={minimumHeadingLevel} />;
    case "section-header": return <SectionHeader css={{ paddingInline: 0 }}
      heading={<H2>{block.title}</H2>}
      bodyContent={<StrapiBlocksRenderer content={block.text} minimumHeadingLevel={2} />}
    />;
    case "columns": return <div css={stylesColumns}>
      <StrapiBlocksRenderer content={block.left} minimumHeadingLevel={minimumHeadingLevel} />
      <StrapiBlocksRenderer content={block.right} minimumHeadingLevel={minimumHeadingLevel} />
    </div>;
    case "image": return <figure>
      <Image image={block.image} />
      {block.caption && <figcaption>{block.caption}</figcaption>}
    </figure>;
    case "gallery": return <ImageGallery images={block.images} />;
    case "carousel": return <ImageCarousel slides={block.slides} />;
    case "contact-booking-cta": return <ContactBanner />;
    case "team-profiles": return block.people.length > 0 && <ProviderProfileList providers={block.people} />;
  }
}

export function PageBlocks({ blocks, minimumHeadingLevel = 2 }: {
  blocks: PreparedPageBlock[];
  minimumHeadingLevel?: 1 | 2;
}) {
  return <div css={stylesBlockList}>
    {blocks.map((block, index) => <RenderBlock key={index} block={block} minimumHeadingLevel={minimumHeadingLevel} />)}
  </div>;
}
