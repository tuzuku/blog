import type { SiteConfig } from "./site-config";

export type GiscusConfig = SiteConfig["giscus"];
export type GiscusTheme = "light" | "dark";

export const GISCUS_ORIGIN = "https://giscus.app";
export const GISCUS_SCRIPT_SRC = "https://giscus.app/client.js";

export const GISCUS_FORWARDED_ATTRIBUTES = [
  "data-repo",
  "data-repo-id",
  "data-category",
  "data-category-id",
  "data-mapping",
  "data-strict",
  "data-reactions-enabled",
  "data-emit-metadata",
  "data-input-position",
  "data-lang",
  "data-loading",
] as const;

export type GiscusContainerAttribute =
  (typeof GISCUS_FORWARDED_ATTRIBUTES)[number];

export interface GiscusMountConfig {
  repo: string;
  repoId: string;
  category: string;
  categoryId: string;
  mapping: string;
  lang: string;
  strict: "0" | "1";
  reactionsEnabled: "0" | "1";
  emitMetadata: "0" | "1";
  inputPosition: "top" | "bottom";
  loading: "lazy" | "eager";
}

export interface GiscusThemeMessage {
  giscus: {
    setConfig: {
      theme: GiscusTheme;
    };
  };
}

export function isGiscusActive(
  giscus: GiscusConfig,
  postCommentsEnabled: boolean = true,
): boolean {
  if (!postCommentsEnabled || !giscus.enabled) {
    return false;
  }

  return (
    giscus.repo.trim().length > 0 &&
    giscus.repoId.trim().length > 0 &&
    giscus.category.trim().length > 0 &&
    giscus.categoryId.trim().length > 0
  );
}

export function resolveGiscusConfig(
  giscus: GiscusConfig,
  postCommentsEnabled: boolean = true,
): GiscusMountConfig | null {
  if (!isGiscusActive(giscus, postCommentsEnabled)) {
    return null;
  }

  return {
    repo: giscus.repo.trim(),
    repoId: giscus.repoId.trim(),
    category: giscus.category.trim(),
    categoryId: giscus.categoryId.trim(),
    mapping: giscus.mapping.trim() || "pathname",
    lang: giscus.lang.trim() || "zh-CN",
    strict: "0",
    reactionsEnabled: "1",
    emitMetadata: "0",
    inputPosition: "top",
    loading: "lazy",
  };
}

export function buildGiscusContainerAttributes(
  config: GiscusMountConfig,
): Record<GiscusContainerAttribute, string> {
  return {
    "data-repo": config.repo,
    "data-repo-id": config.repoId,
    "data-category": config.category,
    "data-category-id": config.categoryId,
    "data-mapping": config.mapping,
    "data-strict": config.strict,
    "data-reactions-enabled": config.reactionsEnabled,
    "data-emit-metadata": config.emitMetadata,
    "data-input-position": config.inputPosition,
    "data-lang": config.lang,
    "data-loading": config.loading,
  };
}

export function createGiscusThemeMessage(
  theme: GiscusTheme,
): GiscusThemeMessage {
  return {
    giscus: {
      setConfig: {
        theme,
      },
    },
  };
}
