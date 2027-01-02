import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseFrontmatter } from "@astrojs/markdown-remark";
import {
  type PostFrontmatter,
  validatePostFrontmatter,
} from "../../src/lib/post-schema";
import {
  formatPostDate,
  getPostUrl,
  prepareVisiblePosts,
} from "../../src/lib/post-utils";
import { loadSiteConfig } from "../../src/lib/site-config";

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
  data: PostFrontmatter;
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

function detectMarkdownFeatures(body: string): {
  hasFencedCode: boolean;
  hasMermaid: boolean;
  hasTable: boolean;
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
  return { hasFencedCode, hasMermaid, hasTable };
}

export function loadAllPostsFromDisk(): PublishedPostMeta[] {
  const { categories } = loadSiteConfig();
  return collectMarkdownFiles(POSTS_DIR).map((filePath) => {
    const raw = readFileSync(filePath, "utf-8");
    const { frontmatter, content: body } = parseFrontmatter(raw);
    const data = validatePostFrontmatter(frontmatter, categories);
    const { slug, publishedAt } = data;
    return {
      id: slug,
      slug,
      url: getPostUrl(slug),
      distHtmlPath: `posts/${slug}/index.html`,
      body,
      formattedPubDate: formatPostDate(publishedAt),
      ...detectMarkdownFeatures(body),
      data,
    };
  });
}

export function loadPublishedPosts(): PublishedPostMeta[] {
  return prepareVisiblePosts(loadAllPostsFromDisk());
}

export const loadPublishedPostsByDateDesc = loadPublishedPosts;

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
