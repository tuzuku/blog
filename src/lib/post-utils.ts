import { fromMarkdown } from "mdast-util-from-markdown";
import { toString as plainText } from "mdast-util-to-string";

export interface PostLike {
  id: string;
  data: {
    publishedAt: Date;
  };
}

interface PostSource extends PostLike {
  body?: string;
  data: PostLike["data"] & {
    slug: string;
    status: string;
  };
}

export interface TocHeading {
  depth: number;
  slug: string;
  text: string;
}

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function prepareVisiblePosts<T extends PostSource>(
  sources: readonly T[],
  now = new Date(),
): T[] {
  const filesBySlug = new Map<string, string>();
  const visible: T[] = [];
  for (const source of sources) {
    const { slug, publishedAt, status } = source.data;
    const conflict = filesBySlug.get(slug);
    if (conflict) {
      throw new Error(
        `Duplicate slug "${slug}" in ${source.id} and ${conflict}`,
      );
    }
    filesBySlug.set(slug, source.id);
    if (!source.body?.trim()) {
      throw new Error(`Missing article body in ${source.id}`);
    }
    if (status === "published" && publishedAt <= now) {
      visible.push({ ...source, id: slug });
    }
  }
  return visible.sort(
    (a, b) =>
      b.data.publishedAt.getTime() - a.data.publishedAt.getTime() ||
      a.id.localeCompare(b.id, "en"),
  );
}

export function getPostExcerpt(post: {
  data: { excerpt?: string };
  body?: string;
}): string {
  if (post.data.excerpt) return post.data.excerpt;

  for (const node of fromMarkdown(post.body ?? "").children) {
    if (node.type !== "paragraph") continue;
    const text = plainText(node, { includeHtml: false, includeImageAlt: false })
      .replace(/\s+/g, " ")
      .trim();
    if (!text) continue;

    const chars = Array.from(text);
    if (chars.length <= 80) return text;
    const prefix = chars.slice(0, 80).join("");
    const pause = prefix.search(
      /[。！？；，、：.!?;,:][^。！？；，、：.!?;,:]*$/u,
    );
    const end = pause > 0 ? pause : prefix.lastIndexOf(" ");
    return `${end > 0 ? prefix.slice(0, end) : prefix}…`;
  }
  return "";
}

export function getAdjacentPosts<T extends { id: string }>(
  sortedPosts: readonly T[],
  currentId: string,
): { prev: T | null; next: T | null } {
  const index = sortedPosts.findIndex((post) => post.id === currentId);
  if (index === -1) {
    return { prev: null, next: null };
  }
  return {
    prev: index > 0 ? (sortedPosts[index - 1] ?? null) : null,
    next:
      index < sortedPosts.length - 1 ? (sortedPosts[index + 1] ?? null) : null,
  };
}

export function formatPostDate(date: Date): string {
  const parts = DATE_FORMATTER.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return `${year}.${month}.${day}`;
}

export function getPostUrl(slug: string): string {
  return `/posts/${slug}/`;
}

export function getCategoryUrl(category: string): string {
  return `/categories/${encodeURIComponent(category)}/`;
}

export function getTagUrl(tag: string): string {
  return `/tags/${encodeURIComponent(tag)}/`;
}

export function extractTocHeadings(
  headings: readonly TocHeading[],
): TocHeading[] {
  const sections = headings.filter((heading) => heading.depth === 2);
  return sections.length >= 2 ? sections : [];
}
