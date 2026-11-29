import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect } from "vitest";

export const DIST_DIR = path.resolve(process.cwd(), "dist");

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
