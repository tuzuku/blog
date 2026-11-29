import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import { loadSiteConfig } from "./src/lib/site-config";

const siteConfig = loadSiteConfig();

export default defineConfig({
  site: siteConfig.siteUrl,
  output: "static",
  integrations: [mdx(), sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
});
