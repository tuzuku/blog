import sanitizeHtml from "sanitize-html";
import { compareByPubDateDesc, type PostLike } from "./post-utils";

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

const TEX_ANNOTATION_REGEX =
  /<annotation\b[^>]*\bencoding=["']application\/x-tex["'][^>]*>([\s\S]*?)<\/annotation>/i;

const SHIKI_PRE_REGEX =
  /<pre\b[^>]*\bclass=["'][^"']*\bastro-code\b[^"']*["'][^>]*>\s*<code\b[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi;

function replaceBalancedTagByClass(
  html: string,
  tagName: string,
  classToken: string,
  replacer: (fullMatch: string, innerHtml: string) => string,
): string {
  const startRegex = new RegExp(
    `<${tagName}\\b[^>]*\\bclass=(?:"[^"]*\\b${classToken}\\b[^"]*"|'[^']*\\b${classToken}\\b[^']*')[^>]*>`,
    "gi",
  );
  const tokenRegex = new RegExp(`<(\\/?)${tagName}\\b[^>]*?(/?)>`, "gi");

  let result = "";
  let cursor = 0;

  while (cursor < html.length) {
    startRegex.lastIndex = cursor;
    const startMatch = startRegex.exec(html);
    if (!startMatch) {
      result += html.slice(cursor);
      break;
    }

    const openStart = startMatch.index;
    const openEnd = openStart + startMatch[0].length;
    result += html.slice(cursor, openStart);

    let depth = 1;
    let closeStart = -1;
    let closeEnd = -1;
    tokenRegex.lastIndex = openEnd;

    while (depth > 0) {
      const token = tokenRegex.exec(html);
      if (!token) {
        break;
      }
      const isClosing = token[1] === "/";
      const isSelfClosing = token[2] === "/";
      if (isClosing) {
        depth -= 1;
        if (depth === 0) {
          closeStart = token.index;
          closeEnd = token.index + token[0].length;
        }
      } else if (!isSelfClosing) {
        depth += 1;
      }
    }

    if (closeEnd === -1) {
      result += html.slice(openStart);
      break;
    }

    const fullMatch = html.slice(openStart, closeEnd);
    const innerHtml = html.slice(openEnd, closeStart);
    result += replacer(fullMatch, innerHtml);
    cursor = closeEnd;
  }

  return result;
}

function extractTexAnnotation(katexHtml: string): string | null {
  const match = TEX_ANNOTATION_REGEX.exec(katexHtml);
  const tex = match?.[1]?.trim();
  return tex && tex.length > 0 ? tex : null;
}

function preprocessRssHtml(rawHtml: string): string {
  let cleaned = replaceBalancedTagByClass(
    rawHtml,
    "div",
    "code-block-header",
    () => "",
  );

  cleaned = replaceBalancedTagByClass(
    cleaned,
    "div",
    "code-block",
    (_full, inner) => inner,
  );

  cleaned = cleaned.replace(SHIKI_PRE_REGEX, (_full, innerCode: string) => {
    const plainCode = innerCode.replace(/<\/?span\b[^>]*>/gi, "");
    return `<pre><code>${plainCode}</code></pre>`;
  });

  cleaned = replaceBalancedTagByClass(
    cleaned,
    "span",
    "callout-icon",
    () => "",
  );

  cleaned = replaceBalancedTagByClass(
    cleaned,
    "span",
    "katex-display",
    (full) => {
      const tex = extractTexAnnotation(full);
      return tex ? `<pre class="math-block"><code>${tex}</code></pre>` : "";
    },
  );

  cleaned = replaceBalancedTagByClass(cleaned, "span", "katex", (full) => {
    const tex = extractTexAnnotation(full);
    return tex ? `<code>${tex}</code>` : "";
  });

  return cleaned;
}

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
  const preprocessed = preprocessRssHtml(rawHtml);

  return sanitizeHtml(preprocessed, {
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
  return [...posts].sort(compareByPubDateDesc);
}
