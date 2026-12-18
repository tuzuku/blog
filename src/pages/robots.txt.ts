import type { APIRoute } from "astro";
import { loadSiteConfig } from "../lib/site-config";

export const GET: APIRoute = ({ site }) => {
  const siteConfig = loadSiteConfig();
  const base = site ?? new URL(siteConfig.siteUrl);
  const sitemapUrl = new URL("/sitemap-index.xml", base).href;
  const body = `User-agent: *\nAllow: /\n\nSitemap: ${sitemapUrl}\n`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
