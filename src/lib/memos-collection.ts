import { type CollectionEntry, getCollection } from "astro:content";

export type MemoEntry = CollectionEntry<"memos">;

export async function getPublishedMemos(): Promise<MemoEntry[]> {
  const entries = await getCollection("memos", (entry) => {
    if (!entry.body || entry.body.trim().length === 0) {
      throw new Error(
        `Invalid memo "${entry.id}": Markdown body must not be empty`,
      );
    }
    return import.meta.env.PROD ? !entry.data.draft : true;
  });

  return entries.sort((a, b) => {
    const timeDiff = b.data.pubDate.getTime() - a.data.pubDate.getTime();
    if (timeDiff !== 0) {
      return timeDiff;
    }
    return a.id.localeCompare(b.id);
  });
}
