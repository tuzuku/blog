import { z } from "astro/zod";
import { formatZodIssues, parseStrictDate } from "./validation";

const nonEmptyString = z.string().trim().min(1, "must not be empty");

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
    slug: nonEmptyString.regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "must use lowercase letters, digits and hyphens",
    ),
    publishedAt: strictDateSchema,
    status: nonEmptyString,
    excerpt: nonEmptyString.optional(),
    readingMinutes: z.number().int().positive().optional(),
    updatedDate: strictDateSchema.optional(),
    category: categorySchema,
    tags: z.array(nonEmptyString).default([]),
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
    throw new Error(
      `Invalid post frontmatter:\n${formatZodIssues(result.error.issues)}`,
    );
  }
  return result.data;
}
