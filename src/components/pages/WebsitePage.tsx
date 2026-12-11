import { useEffect, useRef, useState } from "react";
import { css } from "@emotion/react";
import type { MediaDescriptor } from "../../content/models";
import type { SitePageBlock } from "../../server/content/site-pages";
import { colours, gridSpacing } from "../../styles/theme";
import { H1 } from "../headings";
import { Layout } from "../layouts/default";
import { Container } from "../containers";
import { Image } from "../media/image";
import { ReactPage, type PageContextProps } from "../ReactPage";
import { StrapiBlocksRenderer } from "../strapi/blocks-renderer";
import { ProviderProfileList, type ProviderViewItem } from "../providers/profile-list";
import { FaIcons, IconStyles } from "../font-awesome";

type WebsitePageBlock = Exclude<SitePageBlock, { kind: "team-profiles" }> |
  { kind: "team-profiles"; people: ProviderViewItem[] };

interface WebsitePageProps extends PageContextProps {
  title: string;
  blocks: WebsitePageBlock[];
}

const stylesContent = css`
  padding-block: 3rem;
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
  width: min(100%, 57rem);
  margin-inline: auto;
  @media (min-width: 48rem) {
    width: min(calc(100% - 7rem), 57rem);
    button:first-of-type { inset-inline-start: -3.5rem; }
    button:last-of-type { inset-inline-end: -3.5rem; }
  }

  [aria-roledescription="slide"] {
    background: #e7ede8;
    border-radius: 0.75rem;
    overflow: hidden;
    position: absolute;
    inset: 0;
  }

  [aria-roledescription="slide"] img {
    width: 100%;
    height: 100%;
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

    @media (min-width: 48rem) { flex-basis: calc((100% - 1rem) / 2); }
    @media (min-width: 64rem) { flex-basis: calc((100% - 3rem) / 4); }
  }

  figure > div {
    aspect-ratio: 3 / 2;
    border-radius: 0.75rem;
    overflow: hidden;
  }

  img { width: 100%; height: 100%; }
`;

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
    <div><Image image={image} fit="cover" /></div>
    {image.caption && <figcaption>{image.caption}</figcaption>}
  </figure>);

  return <div css={stylesMediaArrows} role="group" aria-label="Image gallery">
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
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  margin-block-start: 0.25rem;

  button {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: ${colours.brandPrimary};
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
  button:hover { background: #e7ede8; }
  button:focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
`;

const stylesSlideStatus = css`
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
  overflow: hidden;
  white-space: nowrap;
`;

function ImageCarousel({ images }: { images: MediaDescriptor[] }) {
  const [active, setActive] = useState(0);
  if (!images.length) return null;
  if (images.length === 1) return <Image image={images[0]} />;

  return <div role="group" aria-roledescription="carousel" aria-label="Images">
    <div css={[stylesMediaArrows, stylesCarouselFrame]}>
      <div role="group" aria-roledescription="slide" aria-label={`${active + 1} of ${images.length}`}>
        <Image image={images[active]} fit="contain" />
      </div>
      <button type="button" aria-label="Previous image" aria-disabled={active === 0}
        onClick={() => setActive(Math.max(0, active - 1))}>
        <FaIcons iconStyle={IconStyles.SOLID} icon="chevron-left" />
      </button>
      <button type="button" aria-label="Next image" aria-disabled={active === images.length - 1}
        onClick={() => setActive(Math.min(images.length - 1, active + 1))}>
        <FaIcons iconStyle={IconStyles.SOLID} icon="chevron-right" />
      </button>
    </div>
    <div css={stylesCarouselDots} role="group" aria-label="Choose an image">
      {images.map((_, index) => <button key={index} type="button"
        aria-label={`Show image ${index + 1}`} aria-current={active === index ? "true" : undefined}
        onClick={() => setActive(index)} />)}
    </div>
    <span css={stylesSlideStatus} aria-live="polite" aria-atomic="true">Image {active + 1} of {images.length}</span>
  </div>;
}

function RenderBlock({ block }: { block: WebsitePageBlock }) {
  switch (block.kind) {
    case "rich-text": return <StrapiBlocksRenderer content={block.text} minimumHeadingLevel={2} />;
    case "columns": return <div css={stylesColumns}>
      <StrapiBlocksRenderer content={block.left} minimumHeadingLevel={2} />
      <StrapiBlocksRenderer content={block.right} minimumHeadingLevel={2} />
    </div>;
    case "image": return <figure>
      <Image image={block.image} />
      {block.caption && <figcaption>{block.caption}</figcaption>}
    </figure>;
    case "gallery": return <ImageGallery images={block.images} />;
    case "carousel": return <ImageCarousel images={block.images} />;
    case "team-profiles": return block.people.length > 0 && <ProviderProfileList providers={block.people} />;
  }
}

export function WebsitePage({ title, blocks, ...context }: WebsitePageProps) {
  return <ReactPage {...context}>
    <Layout><main><Container css={stylesContent}>
      <H1>{title}</H1>
      {blocks.map((block, index) => <RenderBlock key={index} block={block} />)}
    </Container></main></Layout>
  </ReactPage>;
}
