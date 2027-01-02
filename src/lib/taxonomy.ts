import {
  formatPostDate,
  getCategoryUrl,
  getTagUrl,
  type PostLike,
} from "./post-utils";

export interface TaxonomyPostLike extends PostLike {
  data: PostLike["data"] & {
    category: string;
    tags: readonly string[];
  };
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
  visiblePosts: readonly T[],
  presetCategories: readonly string[],
): CategorySummary<T>[] {
  const buckets = new Map<string, T[]>();

  for (const category of presetCategories) {
    buckets.set(category, []);
  }

  for (const post of visiblePosts) {
    const bucket = buckets.get(post.data.category);
    if (bucket) {
      bucket.push(post);
    }
  }

  return presetCategories.map((name) => {
    const categoryPosts = buckets.get(name) ?? [];
    return {
      name,
      url: getCategoryUrl(name),
      count: categoryPosts.length,
      posts: categoryPosts,
    };
  });
}

export function buildTagSummaries<T extends TaxonomyPostLike>(
  visiblePosts: readonly T[],
): TagSummary<T>[] {
  const buckets = new Map<string, T[]>();

  for (const post of visiblePosts) {
    for (const tag of new Set(post.data.tags.map((value) => value.trim()))) {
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
      return {
        name,
        url: getTagUrl(name),
        count: taggedPosts.length,
        posts: taggedPosts,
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
  chronologicalPosts: readonly T[],
): ArchiveYearGroup<T>[] {
  const groups = new Map<number, T[]>();
  for (const post of chronologicalPosts) {
    const year = Number(formatPostDate(post.data.publishedAt).slice(0, 4));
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
