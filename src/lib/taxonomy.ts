import {
  filterVisiblePosts,
  formatPostDate,
  getCategoryUrl,
  getTagUrl,
  type PostLike,
  sortPosts,
} from "./post-utils";

export interface TaxonomyPostLike extends PostLike {
  data: PostLike["data"] & {
    category: string;
    tags: readonly string[];
  };
}

export interface TaxonomyOptions {
  includeDrafts?: boolean;
}

export interface CategorySummary<
  T extends TaxonomyPostLike = TaxonomyPostLike,
> {
  name: string;
  url: string;
  count: number;
  posts: T[];
}

export interface TagSummary<T extends TaxonomyPostLike = TaxonomyPostLike> {
  name: string;
  url: string;
  count: number;
  posts: T[];
}

export interface ArchiveYearGroup<T extends PostLike = PostLike> {
  year: number;
  count: number;
  posts: T[];
}

export function buildCategorySummaries<T extends TaxonomyPostLike>(
  posts: readonly T[],
  presetCategories: readonly string[],
  options?: TaxonomyOptions,
): CategorySummary<T>[] {
  const visible = filterVisiblePosts(posts, !options?.includeDrafts);
  const buckets = new Map<string, T[]>();

  for (const category of presetCategories) {
    buckets.set(category, []);
  }

  for (const post of visible) {
    const bucket = buckets.get(post.data.category);
    if (bucket) {
      bucket.push(post);
    }
  }

  return presetCategories.map((name) => {
    const categoryPosts = sortPosts(buckets.get(name) ?? []);
    return {
      name,
      url: getCategoryUrl(name),
      count: categoryPosts.length,
      posts: categoryPosts,
    };
  });
}

export function buildTagSummaries<T extends TaxonomyPostLike>(
  posts: readonly T[],
  options?: TaxonomyOptions,
): TagSummary<T>[] {
  const visible = filterVisiblePosts(posts, !options?.includeDrafts);
  const buckets = new Map<string, T[]>();

  for (const post of visible) {
    for (const rawTag of new Set(post.data.tags)) {
      const tag = rawTag.trim();
      if (!tag) continue;
      const bucket = buckets.get(tag);
      if (bucket) {
        bucket.push(post);
      } else {
        buckets.set(tag, [post]);
      }
    }
  }

  return Array.from(buckets.entries())
    .map(([name, taggedPosts]) => {
      const sorted = sortPosts(taggedPosts);
      return {
        name,
        url: getTagUrl(name),
        count: sorted.length,
        posts: sorted,
      };
    })
    .sort((a, b) => {
      if (b.count !== a.count) {
        return b.count - a.count;
      }
      return a.name.localeCompare(b.name, "zh-CN");
    });
}

export function buildYearlyArchive<T extends PostLike>(
  posts: readonly T[],
  options?: TaxonomyOptions,
): ArchiveYearGroup<T>[] {
  const visible = filterVisiblePosts(posts, !options?.includeDrafts);
  const chronological = [...visible].sort((a, b) => {
    const timeDiff = b.data.pubDate.getTime() - a.data.pubDate.getTime();
    if (timeDiff !== 0) {
      return timeDiff;
    }
    return a.id.localeCompare(b.id);
  });

  const groups = new Map<number, T[]>();
  for (const post of chronological) {
    const year = Number(formatPostDate(post.data.pubDate).slice(0, 4));
    const bucket = groups.get(year);
    if (bucket) {
      bucket.push(post);
    } else {
      groups.set(year, [post]);
    }
  }

  return Array.from(groups.entries())
    .sort(([yearA], [yearB]) => yearB - yearA)
    .map(([year, yearPosts]) => ({
      year,
      count: yearPosts.length,
      posts: yearPosts,
    }));
}
