import type { APIRoute } from "astro";
import { renderSiteFaviconSvg } from "../lib/site-avatar";
import { loadSiteConfig } from "../lib/site-config";

export const GET: APIRoute = () => {
  const siteConfig = loadSiteConfig();
  const svg = renderSiteFaviconSvg(siteConfig);
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
    },
  });
};
