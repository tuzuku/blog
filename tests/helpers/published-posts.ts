import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import {
  compareByPubDateDesc,
  formatPostDate,
  getPostUrl,
  sortPosts,
} from "../../src/lib/post-utils";
import { parseStrictDate } from "../../src/lib/validation";

export const POSTS_DIR = path.resolve(process.cwd(), "src/content/posts");
export const DIST_DIR = path.resolve(process.cwd(), "dist");

export interface PublishedPostMeta {
  id: string;
  slug: string;
  url: string;
  distHtmlPath: string;
  body: string;
  formattedPubDate: string;
  hasFencedCode: boolean;
  hasMermaid: boolean;
  hasTable: boolean;
  hasBlockquote: boolean;
  data: {
    title: string;
    description: string;
    pubDate: Date;
    updatedDate?: Date;
    category: string;
    tags: string[];
    draft: boolean;
    pinned: boolean;
    cover?: string;
    comments: boolean;
  };
}

function collectMarkdownFiles(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMarkdownFiles(fullPath));
    } else if (entry.isFile() && /\.(md|mdx)$/i.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

function deriveSlug(filePath: string): string {
  const relative = path.relative(POSTS_DIR, filePath).split(path.sep).join("/");
  const stripped = relative
    .replace(/\.(md|mdx)$/i, "")
    .replace(/\/index$/i, "");
  return stripped.toLowerCase();
}

function parseFrontmatterAndBody(raw: string): {
  frontmatter: Record<string, unknown>;
  body: string;
} {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    throw new Error("Missing YAML frontmatter block in markdown post");
  }
  const parsed = parseYaml(match[1] ?? "");
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Frontmatter did not parse to an object");
  }
  return {
    frontmatter: parsed as Record<string, unknown>,
    body: match[2] ?? "",
  };
}

function detectMarkdownFeatures(body: string): {
  hasFencedCode: boolean;
  hasMermaid: boolean;
  hasTable: boolean;
  hasBlockquote: boolean;
} {
  let hasFencedCode = false;
  let hasMermaid = false;
  let inFence = false;
  const nonCodeLines: string[] = [];

  for (const line of body.split(/\r?\n/)) {
    const fenceMatch = line.match(/^```([a-zA-Z0-9_-]*)\s*$/);
    if (fenceMatch) {
      if (!inFence) {
        inFence = true;
        const lang = (fenceMatch[1] ?? "").trim().toLowerCase();
        if (lang === "mermaid") {
          hasMermaid = true;
        } else if (lang !== "math") {
          hasFencedCode = true;
        }
      } else {
        inFence = false;
      }
      continue;
    }
    if (!inFence) {
      nonCodeLines.push(line);
    }
  }

  const withoutCodeBlocks = nonCodeLines.join("\n");
  const hasTable = /^\|.+\|\s*\n\|[\s:|-]+\|/m.test(withoutCodeBlocks);
  const hasBlockquote = /^>\s+\S/m.test(withoutCodeBlocks);

  return { hasFencedCode, hasMermaid, hasTable, hasBlockquote };
}

export function loadAllPostsFromDisk(): PublishedPostMeta[] {
  const files = collectMarkdownFiles(POSTS_DIR);
  return files.map((filePath) => {
    const raw = readFileSync(filePath, "utf-8");
    const { frontmatter, body } = parseFrontmatterAndBody(raw);
    const slug = deriveSlug(filePath);

    const pubDate = parseStrictDate(frontmatter.pubDate);
    if (!pubDate) {
      throw new Error(`Invalid pubDate in ${filePath}`);
    }
    const updatedDate =
      frontmatter.updatedDate !== undefined
        ? (parseStrictDate(frontmatter.updatedDate) ?? undefined)
        : undefined;

    const tags = Array.isArray(frontmatter.tags)
      ? frontmatter.tags
          .map((item) => String(item).trim())
          .filter((item) => item.length > 0)
      : [];

    const features = detectMarkdownFeatures(body);

    return {
      id: slug,
      slug,
      url: getPostUrl(slug),
      distHtmlPath: `posts/${slug}/index.html`,
      body,
      formattedPubDate: formatPostDate(pubDate),
      ...features,
      data: {
        title: String(frontmatter.title ?? "").trim(),
        description: String(frontmatter.description ?? "").trim(),
        pubDate,
        updatedDate,
        category: String(frontmatter.category ?? "").trim(),
        tags,
        draft: frontmatter.draft === true,
        pinned: frontmatter.pinned === true,
        cover:
          typeof frontmatter.cover === "string" && frontmatter.cover.trim()
            ? frontmatter.cover.trim()
            : undefined,
        comments: frontmatter.comments !== false,
      },
    };
  });
}

export function loadPublishedPosts(): PublishedPostMeta[] {
  const published = loadAllPostsFromDisk().filter((post) => !post.data.draft);
  return sortPosts(published);
}

export function loadPublishedPostsByDateDesc(): PublishedPostMeta[] {
  const published = loadAllPostsFromDisk().filter((post) => !post.data.draft);
  return [...published].sort(compareByPubDateDesc);
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function readBuiltPostTocAnchors(post: PublishedPostMeta): string[] {
  const fullPath = path.join(DIST_DIR, post.distHtmlPath);
  if (!existsSync(fullPath)) {
    return [];
  }
  const html = readFileSync(fullPath, "utf-8");
  const desktopTocMatch = html.match(
    /<nav[^>]*data-toc-desktop[^>]*>([\s\S]*?)<\/nav>/,
  );
  if (!desktopTocMatch) {
    return [];
  }
  return [...(desktopTocMatch[1] ?? "").matchAll(/href="#([^"]+)"/g)].map(
    (match) => match[1] ?? "",
  );
}

export function pickSearchQueryForPost(
  post: PublishedPostMeta,
  prefer: "cjk" | "latin" | "any" = "any",
): string | null {
  const sources = [
    post.data.title,
    post.body
      .replace(/^```[\s\S]*?^```/gm, " ")
      .replace(/[#>*`[\]()!|_~-]/g, " "),
  ];

  const findCjk = (text: string): string | null => {
    const match = text.match(/[\u4e00-\u9fff]{2,4}/);
    return match ? match[0] : null;
  };
  const findLatin = (text: string): string | null => {
    const match = text.match(/[A-Za-z][A-Za-z0-9]{2,15}/);
    return match ? match[0] : null;
  };

  for (const source of sources) {
    if (prefer === "cjk") {
      const hit = findCjk(source);
      if (hit) return hit;
    } else if (prefer === "latin") {
      const hit = findLatin(source);
      if (hit) return hit;
    } else {
      const hit = findCjk(source) ?? findLatin(source);
      if (hit) return hit;
    }
  }
  return null;
}
