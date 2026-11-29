import mdx from "@astrojs/mdx";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import { loadSiteConfig } from "./src/lib/site-config";

const siteConfig = loadSiteConfig();

export default defineConfig({
  site: siteConfig.siteUrl,
  output: "static",
  integrations: [mdx()],
  vite: {
    plugins: [tailwindcss()],
  },
});
