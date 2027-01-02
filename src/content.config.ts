import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { createPostFrontmatterSchema } from "./lib/post-schema";
import { loadSiteConfig } from "./lib/site-config";

const siteConfig = loadSiteConfig();

const posts = defineCollection({
  loader: glob({
    pattern: "**/*.{md,mdx}",
    base: "./src/content/posts",
    // Keep both source files in the store so a duplicate public slug cannot
    // silently replace an entry before we validate the full collection.
    generateId: ({ entry }) => entry,
  }),
  schema: ({ image }) =>
    createPostFrontmatterSchema(siteConfig.categories, {
      coverSchema: image().optional(),
    }),
});

export const collections = {
  posts,
};
