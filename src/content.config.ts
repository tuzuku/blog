import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { memoFrontmatterSchema } from "./lib/memos";

const pages = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/pages" }),
  schema: z.object({
    title: z.string().min(1),
    description: z.string().min(1).optional(),
  }),
});

const memos = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/memos" }),
  schema: memoFrontmatterSchema,
});

export const collections = {
  pages,
  memos,
};
