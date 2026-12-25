import type { RehypePlugin } from "@astrojs/markdown-remark";
import { getClassList, type HastParentNode, visitParent } from "./hast-utils";

export const rehypeRecordMath: RehypePlugin<[]> = () => (tree, file) => {
  let hasMath = false;
  visitParent(tree as unknown as HastParentNode, (node) => {
    hasMath ||= getClassList(node).includes("katex");
    return null;
  });
  // Astro exposes this metadata through render(entry).remarkPluginFrontmatter.
  file.data.astro ??= {};
  file.data.astro.frontmatter ??= {};
  file.data.astro.frontmatter.hasMath = hasMath;
};
