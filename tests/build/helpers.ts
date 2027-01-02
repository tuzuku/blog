import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { expect } from "vitest";

export const DIST_DIR = path.resolve(process.cwd(), "dist");

export function buildFixtureSite(
  preparePosts: (postsDir: string) => void,
): string {
  // Resolve the installed dependencies from the parent, keeping fixtures out of
  // both the real content directory and the production build.
  const project = mkdtempSync(path.resolve("node_modules/.blog-fixtures-"));
  try {
    for (const file of [
      "astro.config.ts",
      "package.json",
      "public",
      "site.config.yml",
      "src",
      "tsconfig.json",
    ]) {
      cpSync(file, path.join(project, file), {
        recursive: true,
        filter: (source) => source !== path.join("src", "content", "posts"),
      });
    }
    const postsDir = path.join(project, "src/content/posts");
    mkdirSync(postsDir, { recursive: true });
    preparePosts(postsDir);
    // The publication rules must also apply in development mode.
    execFileSync(
      path.resolve("node_modules/.bin/astro"),
      ["build", "--mode", "development"],
      {
        cwd: project,
        env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1" },
        timeout: 30_000,
      },
    );
    return project;
  } catch (error) {
    rmSync(project, { recursive: true });
    throw error;
  }
}

export function readDistHtml(relativePath: string): string {
  const fullPath = path.join(DIST_DIR, relativePath);
  expect(
    existsSync(fullPath),
    `Expected built file ${relativePath} to exist in dist/ (run "pnpm build" first)`,
  ).toBe(true);
  return readFileSync(fullPath, "utf-8");
}

export function resolveDistHtmlPathFromUrl(urlPath: string): string {
  const decoded = decodeURIComponent(urlPath).replace(/^\/+|\/+$/g, "");
  return decoded
    ? path.join(DIST_DIR, decoded, "index.html")
    : path.join(DIST_DIR, "index.html");
}

export function readDistHtmlByUrl(urlPath: string): string {
  const fullPath = resolveDistHtmlPathFromUrl(urlPath);
  expect(
    existsSync(fullPath),
    `Expected built file for route "${urlPath}" at ${path.relative(process.cwd(), fullPath)} (run "pnpm build" first)`,
  ).toBe(true);
  return readFileSync(fullPath, "utf-8");
}

export function extractMain(html: string): string {
  const match = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  expect(match).not.toBeNull();
  return match?.[1] ?? "";
}
