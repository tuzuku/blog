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
import { loadSiteConfig } from "./src/lib/site-config";

const siteConfig = loadSiteConfig();

export default defineConfig({
  site: siteConfig.siteUrl,
  output: "static",
  trailingSlash: "never",
  image: {
    layout: "constrained",
    responsiveStyles: true,
  },
  integrations: [
    mdx(),
    sitemap(),
    {
      name: "blog-draft-visibility",
      hooks: {
        "astro:config:setup": ({ command, updateConfig }) => {
          updateConfig({
            vite: {
              define: { "import.meta.env.BLOG_SHOW_DRAFTS": command === "dev" },
            },
          });
        },
      },
    },
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  markdown: {
    syntaxHighlight: {
      type: "shiki",
      excludeLangs: ["math", "mermaid"],
    },
    shikiConfig: {
      themes: {
        light: "vitesse-light",
        dark: "vitesse-dark",
      },
      defaultColor: false,
    },
    processor: unified({
      remarkPlugins: [remarkMath],
      rehypePlugins: [
        rehypeKatex,
        rehypeRecordMath,
        rehypeCallouts,
        rehypeMermaid,
        rehypeCodeBlocks,
      ],
    }),
  },
});
