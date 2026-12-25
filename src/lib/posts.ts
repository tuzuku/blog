import { type CollectionEntry, getCollection } from "astro:content";
import {
  calculateReadingStats,
  compareByPubDateDesc,
  filterVisiblePosts,
  type ReadingStats,
  sortPosts,
} from "./post-utils";

export type PostEntry = CollectionEntry<"posts">;

export async function getVisiblePosts(
  order: "pinned" | "chronological",
): Promise<PostEntry[]> {
  const allPosts = await getCollection("posts");
  const visible = filterVisiblePosts(
    allPosts,
    import.meta.env.BLOG_SHOW_DRAFTS !== true,
  );
  return order === "pinned"
    ? sortPosts(visible)
    : visible.sort(compareByPubDateDesc);
}

export function getPostReadingStats(post: PostEntry): ReadingStats {
  return calculateReadingStats(post.body ?? "");
}
