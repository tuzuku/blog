import type { SiteConfig } from "./site-config";

export type OgImageSource = string | { src: string } | null | undefined;

export interface ResolveOgImageOptions {
  cover?: OgImageSource;
  defaultOgImage: string;
  siteUrl: string | URL;
}

export interface SeoMetaInput {
  siteConfig: SiteConfig;
  site?: URL;
  pathname: string;
  title?: string;
  description?: string;
  ogType?: "website" | "article";
  ogImage?: OgImageSource;
  publishedTime?: Date;
  modifiedTime?: Date;
  tags?: readonly string[];
}

export interface ArticleSeoMeta {
  publishedTime?: string;
  modifiedTime?: string;
  author: string;
  tags: string[];
}

export interface ResolvedSeoMeta {
  title: string;
  ogTitle: string;
  description: string;
  canonicalUrl: string;
  ogType: "website" | "article";
  ogSiteName: string;
  ogLocale: string;
  ogImage: string;
  twitterCard: "summary_large_image";
  article: ArticleSeoMeta | null;
}

function extractImagePath(source: OgImageSource): string | null {
  if (!source) {
    return null;
  }
  const raw = typeof source === "string" ? source : source.src;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function toOgLocale(lang: string): string {
  const trimmed = lang.trim();
  if (trimmed.length === 0) {
    return "zh_CN";
  }
  const [language, region] = trimmed.split(/[-_]/);
  if (!language) {
    return "zh_CN";
  }
  return region
    ? `${language.toLowerCase()}_${region.toUpperCase()}`
    : language.toLowerCase();
}

export function resolveOgImageUrl(options: ResolveOgImageOptions): string {
  const candidate =
    extractImagePath(options.cover) ?? options.defaultOgImage.trim();
  const base =
    options.siteUrl instanceof URL ? options.siteUrl : new URL(options.siteUrl);
  return new URL(candidate, base).href;
}

export function resolveSeoMeta(input: SeoMetaInput): ResolvedSeoMeta {
  const { siteConfig } = input;
  const canonicalBase = input.site ?? new URL(siteConfig.siteUrl);
  const trimmedTitle = input.title?.trim();
  const title = trimmedTitle
    ? `${trimmedTitle} · ${siteConfig.title}`
    : siteConfig.title;
  const ogTitle = trimmedTitle || siteConfig.title;
  const description = input.description?.trim() || siteConfig.description;
  const canonicalUrl = new URL(input.pathname, canonicalBase).href;
  const ogType = input.ogType ?? "website";
  const ogImage = resolveOgImageUrl({
    cover: input.ogImage,
    defaultOgImage: siteConfig.defaultOgImage,
    siteUrl: canonicalBase,
  });

  const article: ArticleSeoMeta | null =
    ogType === "article"
      ? {
          ...(input.publishedTime
            ? { publishedTime: input.publishedTime.toISOString() }
            : {}),
          ...(input.modifiedTime
            ? { modifiedTime: input.modifiedTime.toISOString() }
            : {}),
          author: siteConfig.author.name,
          tags: [...(input.tags ?? [])],
        }
      : null;

  return {
    title,
    ogTitle,
    description,
    canonicalUrl,
    ogType,
    ogSiteName: siteConfig.title,
    ogLocale: toOgLocale(siteConfig.lang),
    ogImage,
    twitterCard: "summary_large_image",
    article,
  };
}
