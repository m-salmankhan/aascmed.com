import { useState } from "react";
import { css } from "@emotion/react";
import type { MediaDescriptor } from "../../content/models";
import type { SitePageBlock } from "../../server/content/site-pages";
import { gridSpacing } from "../../styles/theme";
import { H1, H2 } from "../headings";
import { Layout } from "../layouts/default";
import { Container } from "../containers";
import { Image } from "../media/image";
import { ReactPage, type PageContextProps } from "../ReactPage";
import { StrapiBlocksRenderer } from "../strapi/blocks-renderer";
import { ProviderProfileList, type ProviderViewItem } from "../providers/profile-list";
import { stylesButton, stylesBtnSecondary } from "../buttons";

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

const stylesGallery = css`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr));
  gap: 1rem;
  align-items: start;
`;

const stylesControls = css`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-block-start: 1rem;
  button[aria-disabled="true"] { opacity: 0.55; cursor: default; }
`;

function ImageCarousel({ images }: { images: MediaDescriptor[] }) {
  const [active, setActive] = useState(0);
  if (!images.length) return null;
  if (images.length === 1) return <Image image={images[0]} />;

  return <div role="group" aria-roledescription="carousel" aria-label="Images">
    <div role="group" aria-roledescription="slide" aria-label={`${active + 1} of ${images.length}`}>
      <Image image={images[active]} />
    </div>
    <div css={stylesControls}>
      <button type="button" css={[stylesButton, stylesBtnSecondary]} aria-disabled={active === 0}
        onClick={() => setActive(Math.max(0, active - 1))}>Previous image</button>
      <button type="button" css={[stylesButton, stylesBtnSecondary]} aria-disabled={active === images.length - 1}
        onClick={() => setActive(Math.min(images.length - 1, active + 1))}>Next image</button>
      <span aria-live="polite" aria-atomic="true">Image {active + 1} of {images.length}</span>
    </div>
  </div>;
}

function RenderBlock({ block }: { block: WebsitePageBlock }) {
  switch (block.kind) {
    case "heading": return <H2>{block.text}</H2>;
    case "rich-text": return <StrapiBlocksRenderer content={block.text} minimumHeadingLevel={2} />;
    case "columns": return <div css={stylesColumns}>
      <StrapiBlocksRenderer content={block.left} minimumHeadingLevel={2} />
      <StrapiBlocksRenderer content={block.right} minimumHeadingLevel={2} />
    </div>;
    case "image": return <figure>
      <Image image={block.image} />
      {block.caption && <figcaption>{block.caption}</figcaption>}
    </figure>;
    case "gallery": return block.images.length > 0 && <div css={stylesGallery}>
      {block.images.map((image, index) => <Image key={index} image={image} />)}
    </div>;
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
