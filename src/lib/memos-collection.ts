import { type CollectionEntry, getCollection } from "astro:content";
import { compareByPubDateDesc } from "./post-utils";

export type MemoEntry = CollectionEntry<"memos">;

export async function getPublishedMemos(): Promise<MemoEntry[]> {
  const entries = await getCollection("memos", (entry) => {
    if (!entry.body || entry.body.trim().length === 0) {
      throw new Error(
        `Invalid memo "${entry.id}": Markdown body must not be empty`,
      );
    }
    return true;
  });

  return entries.sort(compareByPubDateDesc);
}
