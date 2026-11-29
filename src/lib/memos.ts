import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { formatZodIssues, parseStrictDate } from "./validation";

const memoDateSchema = z.unknown().transform((value, ctx) => {
  const parsed = parseStrictDate(value);
  if (!parsed) {
    ctx.addIssue({
      code: "custom",
      message:
        "must be a valid ISO date or timestamp (e.g. 2026-11-28T21:15:00+08:00)",
    });
    return z.NEVER;
  }
  return parsed;
});

const memoTagSchema = z.string().trim().min(1, "tag must not be empty");

export const memoFrontmatterSchema = z.object({
  pubDate: memoDateSchema,
  tags: z
    .array(memoTagSchema)
    .refine(
      (tags) => new Set(tags).size === tags.length,
      "tags must not contain duplicate values",
    )
    .default([]),
});

export type MemoFrontmatter = z.infer<typeof memoFrontmatterSchema>;

export interface ParsedMemoDocument {
  frontmatter: MemoFrontmatter;
  body: string;
}

export function parseMemoFrontmatter(input: unknown): MemoFrontmatter {
  const result = memoFrontmatterSchema.safeParse(input);
  if (!result.success) {
    throw new Error(
      `Invalid memo frontmatter:\n${formatZodIssues(result.error.issues)}`,
    );
  }
  return result.data;
}

export function parseMemoDocument(rawMarkdown: string): ParsedMemoDocument {
  const match = rawMarkdown.match(
    /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/,
  );
  if (!match) {
    throw new Error("Invalid memo document: missing YAML frontmatter block");
  }

  let parsedYaml: unknown;
  try {
    parsedYaml = parseYaml(match[1] ?? "");
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid memo frontmatter YAML syntax: ${detail}`);
  }

  const frontmatter = parseMemoFrontmatter(parsedYaml);
  const body = (match[2] ?? "").trim();
  if (body.length === 0) {
    throw new Error("Invalid memo document: Markdown body must not be empty");
  }

  return { frontmatter, body };
}

const MEMO_DATE_FORMATTER = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatMemoDateTime(date: Date): string {
  const parts = MEMO_DATE_FORMATTER.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

export interface MemoTagCount {
  tag: string;
  count: number;
}

export function collectMemoTags(
  memos: readonly { data: { tags: readonly string[] } }[],
): MemoTagCount[] {
  const counts = new Map<string, number>();
  for (const memo of memos) {
    for (const tag of memo.data.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => {
      if (b.count !== a.count) {
        return b.count - a.count;
      }
      return a.tag.localeCompare(b.tag, "zh-CN");
    });
}
