export interface DatedEntryLike {
  id: string;
  data: {
    pubDate: Date;
  };
}

export interface PostLike extends DatedEntryLike {
  data: {
    pubDate: Date;
    draft: boolean;
    pinned: boolean;
  };
}

export interface ReadingStats {
  words: number;
  minutes: number;
}

export interface TocHeading {
  depth: number;
  slug: string;
  text: string;
}

const CJK_CHARS_PER_MINUTE = 300;
const LATIN_WORDS_PER_MINUTE = 200;

const CJK_CHAR_REGEX = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
const LATIN_WORD_REGEX = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g;

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function filterVisiblePosts<T extends PostLike>(
  posts: readonly T[],
  isProd: boolean,
): T[] {
  return isProd ? posts.filter((post) => !post.data.draft) : [...posts];
}

export function compareByPubDateDesc<T extends DatedEntryLike>(
  a: T,
  b: T,
): number {
  const timeDiff = b.data.pubDate.getTime() - a.data.pubDate.getTime();
  if (timeDiff !== 0) {
    return timeDiff;
  }
  return a.id.localeCompare(b.id);
}

export function sortPosts<T extends PostLike>(posts: readonly T[]): T[] {
  return [...posts].sort((a, b) => {
    if (a.data.pinned !== b.data.pinned) {
      return a.data.pinned ? -1 : 1;
    }
    return compareByPubDateDesc(a, b);
  });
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

export function calculateReadingStats(rawMarkdown: string): ReadingStats {
  const cleaned = rawMarkdown
    .replace(/^---[\s\S]*?\n---\s*/, "")
    .replace(/^```.*$/gm, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, " $1 ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, " $1 ")
    .replace(/<[^>]+>/g, " ")
    .replace(/https?:\/\/\S+/g, " ");

  const cjkMatches = cleaned.match(CJK_CHAR_REGEX);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;

  const withoutCjk = cleaned.replace(CJK_CHAR_REGEX, " ");
  const latinMatches = withoutCjk.match(LATIN_WORD_REGEX);
  const latinCount = latinMatches ? latinMatches.length : 0;

  const words = cjkCount + latinCount;
  const minutes = Math.max(
    1,
    Math.ceil(
      cjkCount / CJK_CHARS_PER_MINUTE + latinCount / LATIN_WORDS_PER_MINUTE,
    ),
  );

  return { words, minutes };
}

export function formatPostDate(date: Date): string {
  const parts = DATE_FORMATTER.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function getPostUrl(slug: string): string {
  return `/posts/${slug}`;
}

export function getCategoryUrl(category: string): string {
  return `/categories/${encodeURIComponent(category)}`;
}

export function getTagUrl(tag: string): string {
  return `/tags/${encodeURIComponent(tag)}`;
}

export function extractTocHeadings(
  headings: readonly TocHeading[],
): TocHeading[] {
  return headings.filter(
    (heading) => heading.depth === 2 || heading.depth === 3,
  );
}
