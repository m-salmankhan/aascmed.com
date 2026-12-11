import { css } from "@emotion/react";
import { H1 } from "../headings";
import { Layout } from "../layouts/default";
import { Container } from "../containers";
import { ReactPage, type PageContextProps } from "../ReactPage";
import { PageBlocks, type PreparedPageBlock } from "./PageBlocks";

interface WebsitePageProps extends PageContextProps {
  title: string;
  blocks: PreparedPageBlock[];
}

const stylesContent = css`
  padding-block: 3rem;
  overflow-wrap: anywhere;
`;

export function WebsitePage({ title, blocks, ...context }: WebsitePageProps) {
  return <ReactPage {...context}>
    <Layout><main><Container css={stylesContent}>
      <H1>{title}</H1>
      <PageBlocks blocks={blocks} />
    </Container></main></Layout>
  </ReactPage>;
}
