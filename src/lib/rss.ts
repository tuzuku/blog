import sanitizeHtml from "sanitize-html";
import type { PostLike } from "./post-utils";

const RSS_ALLOWED_TAGS = [
  ...sanitizeHtml.defaults.allowedTags,
  "img",
  "figure",
  "figcaption",
  "del",
  "ins",
  "mark",
  "section",
  "aside",
  "details",
  "summary",
];

const RSS_ALLOWED_ATTRIBUTES: sanitizeHtml.IOptions["allowedAttributes"] = {
  ...sanitizeHtml.defaults.allowedAttributes,
  a: ["href", "name", "target", "rel"],
  img: ["src", "alt", "title", "width", "height"],
  code: ["class"],
  pre: ["class"],
  span: ["class"],
  h1: ["id"],
  h2: ["id"],
  h3: ["id"],
  h4: ["id"],
  h5: ["id"],
  h6: ["id"],
};

function toAbsoluteUrl(value: string, base: URL): string {
  const trimmed = value.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return new URL(trimmed, base).href;
  }
  return trimmed;
}

export function sanitizeRssHtml(
  rawHtml: string,
  siteUrl: string | URL,
): string {
  const base = siteUrl instanceof URL ? siteUrl : new URL(siteUrl);

  return sanitizeHtml(rawHtml, {
    allowedTags: RSS_ALLOWED_TAGS,
    allowedAttributes: RSS_ALLOWED_ATTRIBUTES,
    transformTags: {
      img: (tagName, attribs) => {
        const nextAttribs = { ...attribs };
        if (nextAttribs.src) {
          nextAttribs.src = toAbsoluteUrl(nextAttribs.src, base);
        }
        return { tagName, attribs: nextAttribs };
      },
      a: (tagName, attribs) => {
        const nextAttribs = { ...attribs };
        if (nextAttribs.href) {
          nextAttribs.href = toAbsoluteUrl(nextAttribs.href, base);
        }
        return { tagName, attribs: nextAttribs };
      },
    },
  }).trim();
}

export function sortPostsForRss<T extends PostLike>(posts: readonly T[]): T[] {
  return [...posts].sort((a, b) => {
    const timeDiff = b.data.pubDate.getTime() - a.data.pubDate.getTime();
    if (timeDiff !== 0) {
      return timeDiff;
    }
    return a.id.localeCompare(b.id);
  });
}
