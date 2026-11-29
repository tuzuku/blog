import { type CollectionEntry, getCollection } from "astro:content";
import {
  calculateReadingStats,
  filterVisiblePosts,
  type ReadingStats,
  sortPosts,
} from "./post-utils";

export type PostEntry = CollectionEntry<"posts">;

export async function getPublishedPosts(): Promise<PostEntry[]> {
  const allPosts = await getCollection("posts");
  const visible = filterVisiblePosts(allPosts, import.meta.env.PROD);
  return sortPosts(visible);
}

export function getPostReadingStats(post: PostEntry): ReadingStats {
  return calculateReadingStats(post.body ?? "");
}
