import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { formatZodIssues } from "./validation";

const nonEmptyString = z.string().trim().min(1, "must not be empty");

const httpUrlSchema = nonEmptyString.refine((value) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}, "must be a valid http(s) URL");

const hrefSchema = nonEmptyString.refine((value) => {
  if (value.startsWith("/") && !value.startsWith("//")) {
    return true;
  }
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}, "must be a root-relative path or a valid http(s)/mailto URL");

const assetPathSchema = nonEmptyString.refine((value) => {
  if (value.startsWith("/") && !value.startsWith("//")) {
    return true;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}, "must be a root-relative path or a valid http(s) URL");

const positiveInt = z
  .number()
  .int("must be an integer")
  .min(1, "must be at least 1");

const navItemSchema = z.object({
  label: nonEmptyString,
  href: hrefSchema,
});

const socialIconSchema = z.enum([
  "github",
  "email",
  "rss",
  "x",
  "mastodon",
  "web",
]);

const socialItemSchema = z.object({
  label: nonEmptyString,
  href: hrefSchema,
  icon: socialIconSchema.default("web"),
});

const authorSchema = z.object({
  name: nonEmptyString,
  bio: z.string().trim().optional(),
  avatar: assetPathSchema.optional(),
  location: nonEmptyString.optional(),
});

const paginationSchema = z.object({
  homePostsCount: positiveInt,
});

const winkfoldVariantSchema = z.enum([
  "doodles",
  "blocks",
  "profiles",
  "bloom",
  "stamps",
  "pixels",
  "all",
]);

const winkfoldShapeSchema = z.enum(["auto", "circle", "squircle", "square"]);

const winkfoldPaletteSchema = z.enum([
  "sunny",
  "vivid",
  "pastel",
  "editorial",
  "ocean",
  "candy",
  "earth",
  "mono",
  "boring",
]);

const siteAvatarSchema = z.object({
  name: nonEmptyString.optional(),
  variant: winkfoldVariantSchema.default("doodles"),
  avatar: nonEmptyString.optional(),
  colors: z
    .union([winkfoldPaletteSchema, z.array(nonEmptyString).min(1)])
    .default("editorial"),
  shape: winkfoldShapeSchema.default("auto"),
});

const giscusSchema = z.object({
  enabled: z.boolean().default(false),
  repo: z.string().default(""),
  repoId: z.string().default(""),
  category: z.string().default(""),
  categoryId: z.string().default(""),
  mapping: nonEmptyString.default("pathname"),
  lang: nonEmptyString.default("zh-CN"),
});

export const siteConfigSchema = z.object({
  title: nonEmptyString,
  subtitle: nonEmptyString.optional(),
  description: nonEmptyString,
  siteUrl: httpUrlSchema,
  lang: nonEmptyString.default("zh-CN"),
  author: authorSchema,
  nav: z
    .array(navItemSchema)
    .min(1, "must define at least one navigation item"),
  categories: z
    .array(nonEmptyString)
    .min(1, "must define at least one category")
    .refine(
      (items) => new Set(items).size === items.length,
      "categories must not contain duplicate names",
    ),
  socials: z.array(socialItemSchema).default([]),
  pagination: paginationSchema,
  siteAvatar: siteAvatarSchema.default({
    variant: "doodles",
    colors: "editorial",
    shape: "auto",
  }),
  defaultOgImage: nonEmptyString,
  giscus: giscusSchema.default({
    enabled: false,
    repo: "",
    repoId: "",
    category: "",
    categoryId: "",
    mapping: "pathname",
    lang: "zh-CN",
  }),
});

export type SiteConfig = z.infer<typeof siteConfigSchema>;
export type NavItem = z.infer<typeof navItemSchema>;
export type SocialItem = z.infer<typeof socialItemSchema>;

export function parseSiteConfig(rawYaml: string): SiteConfig {
  let parsed: unknown;
  try {
    parsed = parseYaml(rawYaml);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid site.config.yml YAML syntax: ${detail}`);
  }

  const result = siteConfigSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(
      `Invalid site.config.yml configuration:\n${formatZodIssues(result.error.issues)}`,
    );
  }

  return result.data;
}

function resolveDefaultConfigPath(): string {
  const fromCwd = path.resolve(process.cwd(), "site.config.yml");
  if (existsSync(fromCwd)) {
    return fromCwd;
  }
  return fileURLToPath(new URL("../../site.config.yml", import.meta.url));
}

const configCache = new Map<string, { mtimeMs: number; config: SiteConfig }>();

export function loadSiteConfig(configPath?: string): SiteConfig {
  const targetPath = configPath ?? resolveDefaultConfigPath();
  if (!existsSync(targetPath)) {
    throw new Error(`Site configuration file not found at: ${targetPath}`);
  }
  const { mtimeMs } = statSync(targetPath);
  const cached = configCache.get(targetPath);
  if (cached && cached.mtimeMs === mtimeMs) {
    return cached.config;
  }
  const rawYaml = readFileSync(targetPath, "utf-8");
  const config = parseSiteConfig(rawYaml);
  configCache.set(targetPath, { mtimeMs, config });
  return config;
}
