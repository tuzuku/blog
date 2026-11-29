import { z } from "astro/zod";

const nonEmptyString = z.string().trim().min(1, "must not be empty");

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

function isValidCalendarDate(
  year: number,
  month: number,
  day: number,
): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

function parseStrictDate(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return null;
    }
    return new Date(Date.UTC(year, month - 1, day));
  }

  const dateTimeMatch = ISO_DATETIME_REGEX.exec(trimmed);
  if (dateTimeMatch) {
    const year = Number(dateTimeMatch[1]);
    const month = Number(dateTimeMatch[2]);
    const day = Number(dateTimeMatch[3]);
    const hour = Number(dateTimeMatch[4]);
    const minute = Number(dateTimeMatch[5]);
    const second = dateTimeMatch[6] ? Number(dateTimeMatch[6]) : 0;

    if (
      !isValidCalendarDate(year, month, day) ||
      hour > 23 ||
      minute > 59 ||
      second > 59
    ) {
      return null;
    }

    const normalized = trimmed.replace(" ", "T");
    const parsed = new Date(normalized);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  return null;
}

const strictDateSchema = z.unknown().transform((value, ctx) => {
  const parsed = parseStrictDate(value);
  if (!parsed) {
    ctx.addIssue({
      code: "custom",
      message: "must be a valid date (YYYY-MM-DD or ISO 8601)",
    });
    return z.NEVER;
  }
  return parsed;
});

export interface CreatePostSchemaOptions<TCover extends z.ZodType> {
  coverSchema?: TCover;
}

export function createPostFrontmatterSchema<
  TCover extends z.ZodType = z.ZodOptional<z.ZodString>,
>(
  allowedCategories: readonly string[],
  options?: CreatePostSchemaOptions<TCover>,
) {
  if (allowedCategories.length === 0) {
    throw new Error("allowedCategories must contain at least one category");
  }

  const allowedSet = new Set(allowedCategories);
  const categoryListText = allowedCategories.join(", ");

  const categorySchema = nonEmptyString.refine(
    (value) => allowedSet.has(value),
    `must be one of the preset categories declared in site.config.yml (${categoryListText})`,
  );

  const coverField = (options?.coverSchema ??
    nonEmptyString.optional()) as TCover;

  return z.object({
    title: nonEmptyString,
    description: nonEmptyString,
    pubDate: strictDateSchema,
    updatedDate: strictDateSchema.optional(),
    category: categorySchema,
    tags: z.array(nonEmptyString).default([]),
    draft: z.boolean().default(false),
    pinned: z.boolean().default(false),
    cover: coverField,
    comments: z.boolean().default(true),
  });
}

export type PostFrontmatter = z.infer<
  ReturnType<typeof createPostFrontmatterSchema<z.ZodOptional<z.ZodString>>>
>;

export function validatePostFrontmatter(
  input: unknown,
  allowedCategories: readonly string[],
): PostFrontmatter {
  const schema = createPostFrontmatterSchema(allowedCategories);
  const result = schema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const fieldPath =
          issue.path.length > 0 ? issue.path.join(".") : "<root>";
        return `  - ${fieldPath}: ${issue.message}`;
      })
      .join("\n");
    throw new Error(`Invalid post frontmatter:\n${details}`);
  }
  return result.data;
}
