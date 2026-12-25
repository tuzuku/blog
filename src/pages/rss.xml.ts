import { render } from "astro:content";
import mdxRenderer from "@astrojs/mdx/server.js";
import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { getPostUrl } from "../lib/post-utils";
import { getVisiblePosts } from "../lib/posts";
import { sanitizeRssHtml } from "../lib/rss";
import { loadSiteConfig } from "../lib/site-config";

export async function GET(context: APIContext): Promise<Response> {
  const siteConfig = loadSiteConfig();
  const site = context.site ?? new URL(siteConfig.siteUrl);
  const posts = await getVisiblePosts("chronological");

  const container = await AstroContainer.create();
  container.addServerRenderer({ renderer: mdxRenderer });

  const items = await Promise.all(
    posts.map(async (post) => {
      const { Content } = await render(post);
      const rawHtml = await container.renderToString(Content);
      const content = sanitizeRssHtml(rawHtml, site);

      return {
        title: post.data.title,
        description: post.data.description,
        pubDate: post.data.pubDate,
        link: getPostUrl(post.id),
        categories: [post.data.category, ...post.data.tags],
        content,
      };
    }),
  );

  return rss({
    title: siteConfig.title,
    description: siteConfig.description,
    site,
    items,
    trailingSlash: false,
    customData: `<language>${siteConfig.lang}</language>`,
  });
}
