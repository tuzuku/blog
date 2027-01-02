import type { RehypePlugin } from "@astrojs/markdown-remark";
import { slug } from "github-slugger";
import type {} from "mdast-util-mdx-jsx";
import rehypeRaw from "rehype-raw";
import {
  extractTextContent,
  type HastElementNode,
  type HastParentNode,
  isText,
  visitParent,
} from "./hast-utils";

const H1_ERROR =
  "The article title already provides the H1. Use ## for body sections.";

function readExplicitId(node: HastElementNode): string | undefined {
  const id = node.properties?.id;
  if (typeof id === "string" && id) return id;

  // Markdown authors can also write "## Title {#stable-id}".
  const last = node.children.at(-1);
  if (!isText(last)) return;
  const marker = /\s+\{#([^\s{}]+)\}\s*$/.exec(last.value);
  if (!marker) return;
  last.value = last.value.slice(0, marker.index);
  return marker[1];
}

export const rehypeHeadingIds: RehypePlugin<[]> = () => {
  const parseHtml = rehypeRaw();
  return (tree, file) => {
    // Astro normally parses raw HTML after collecting headings. Include HTML
    // headings with author-defined IDs in that collection. MDX is parsed already.
    const root = file.extname === ".mdx" ? tree : parseHtml(tree, file);
    // A literal <h2 id="..."> in MDX is represented as JSX, not HTML.
    headings: for (const [index, child] of root.children.entries()) {
      if (
        child.type !== "mdxJsxFlowElement" ||
        !child.name ||
        !/^h[1-6]$/.test(child.name)
      )
        continue;
      if (child.name === "h1") file.fail(H1_ERROR);
      const properties: Record<string, string> = {};
      for (const attr of child.attributes) {
        if (attr.type !== "mdxJsxAttribute" || typeof attr.value !== "string") {
          continue headings;
        }
        properties[attr.name] = attr.value;
      }
      root.children[index] = {
        type: "element",
        tagName: child.name,
        properties,
        children: child.children,
      };
    }
    const used = new Set<string>(["main-content"]);
    const generated: HastElementNode[] = [];
    visitParent(root as unknown as HastParentNode, (node) => {
      if (node.tagName === "h1") {
        file.fail(H1_ERROR);
      }
      const heading = /^h[1-6]$/.test(node.tagName);
      const id = heading ? readExplicitId(node) : node.properties?.id;
      if (heading) {
        node.properties ??= {};
        node.properties.tabIndex = -1;
        if (typeof id === "string" && id && !used.has(id)) {
          node.properties.id = id;
        } else {
          generated.push(node);
        }
      }
      if (typeof id === "string" && id) used.add(id);
      return null;
    });

    // Reserve explicit IDs before generating any, even when they appear later.
    for (const node of generated) {
      const base = slug(extractTextContent(node).trim()) || "section";
      let id = base;
      let suffix = 2;
      while (used.has(id)) id = `${base}-${suffix++}`;
      used.add(id);
      node.properties = { ...node.properties, id };
    }
    return root;
  };
};
