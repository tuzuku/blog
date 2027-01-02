import { type CollectionEntry, getCollection } from "astro:content";
import { prepareVisiblePosts } from "./post-utils";

export type PostEntry = CollectionEntry<"posts">;

export { getPostExcerpt } from "./post-utils";

export async function getVisiblePosts(): Promise<PostEntry[]> {
  return prepareVisiblePosts(await getCollection("posts"));
}
