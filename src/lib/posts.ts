import { type CollectionEntry, getCollection } from "astro:content";
import {
  calculateReadingStats,
  filterVisiblePosts,
  getAdjacentPosts,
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

export function getAdjacentPublishedPosts(
  posts: readonly PostEntry[],
  currentId: string,
): { prev: PostEntry | null; next: PostEntry | null } {
  return getAdjacentPosts(posts, currentId);
}
