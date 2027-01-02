import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import {
  rehypeCallouts,
  rehypeCodeBlocks,
  rehypeMermaid,
  rehypeRecordMath,
} from "./src/lib/markdown";
import { codeHighlightConfig } from "./src/lib/markdown/code-blocks";
import { rehypeHeadingIds } from "./src/lib/markdown/heading-ids";
import { loadSiteConfig } from "./src/lib/site-config";

const siteConfig = loadSiteConfig();

export default defineConfig({
  site: siteConfig.siteUrl,
  output: "static",
  trailingSlash: "ignore",
  image: {
    layout: "constrained",
    responsiveStyles: true,
  },
  integrations: [mdx(), sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
  markdown: {
    syntaxHighlight: {
      type: "shiki",
      excludeLangs: ["math", "mermaid"],
    },
    shikiConfig: codeHighlightConfig,
    processor: unified({
      remarkPlugins: [remarkMath],
      rehypePlugins: [
        rehypeHeadingIds,
        rehypeKatex,
        rehypeRecordMath,
        rehypeCallouts,
        rehypeMermaid,
        rehypeCodeBlocks,
      ],
    }),
  },
});
