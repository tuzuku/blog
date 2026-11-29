import { parse as parseYaml } from "yaml";
import { z } from "zod";

const ISO_DATE_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

function parseValidDateString(raw: string): Date | null {
  const trimmed = raw.trim();
  const match = ISO_DATE_PATTERN.exec(trimmed);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4] !== undefined ? Number(match[4]) : 0;
  const minute = match[5] !== undefined ? Number(match[5]) : 0;
  const second = match[6] !== undefined ? Number(match[6]) : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }

  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }

  const normalized = trimmed.replace(" ", "T");
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const memoDateSchema = z
  .union(
    [
      z
        .date()
        .refine(
          (date) => !Number.isNaN(date.getTime()),
          "must be a valid date",
        ),
      z
        .string()
        .refine(
          (value) => parseValidDateString(value) !== null,
          "must be a valid ISO date or timestamp (e.g. 2026-11-28T21:15:00+08:00)",
        ),
    ],
    {
      error: "must be a valid date or ISO timestamp string",
    },
  )
  .transform((value) =>
    value instanceof Date ? value : (parseValidDateString(value) as Date),
  );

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
  draft: z.boolean().default(false),
});

export type MemoFrontmatter = z.infer<typeof memoFrontmatterSchema>;

export interface ParsedMemoDocument {
  frontmatter: MemoFrontmatter;
  body: string;
}

export function parseMemoFrontmatter(input: unknown): MemoFrontmatter {
  const result = memoFrontmatterSchema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const fieldPath =
          issue.path.length > 0 ? issue.path.join(".") : "<root>";
        return `  - ${fieldPath}: ${issue.message}`;
      })
      .join("\n");
    throw new Error(`Invalid memo frontmatter:\n${details}`);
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
