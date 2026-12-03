import { createRoot } from "react-dom/client";
import { SiteLink } from "../../src/navigation/link";

createRoot(document.getElementById("root")!).render(
  <SiteLink href="/blog/">Footer Blog</SiteLink>,
);
