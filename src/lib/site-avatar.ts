import { renderAvatarSvg } from "@winkfold/avatars/core";
import type { SiteConfig } from "./site-config";

function resolveBaseAvatarOptions(siteConfig: SiteConfig) {
  const { siteAvatar, author } = siteConfig;
  return {
    name: siteAvatar.name ?? author.name,
    variant: siteAvatar.variant,
    ...(siteAvatar.avatar ? { avatar: siteAvatar.avatar } : {}),
    colors: siteAvatar.colors,
    shape: siteAvatar.shape,
  } as const;
}

export function renderSiteHeaderAvatarSvg(
  siteConfig: SiteConfig,
  size = 28,
): string {
  return renderAvatarSvg({
    ...resolveBaseAvatarOptions(siteConfig),
    size,
    motion: "auto",
    interactive: true,
    embedStyles: true,
    title: false,
    idPrefix: "site-avatar",
  });
}

export function renderSiteFaviconSvg(siteConfig: SiteConfig): string {
  return renderAvatarSvg({
    ...resolveBaseAvatarOptions(siteConfig),
    size: 64,
    motion: "off",
    interactive: false,
    embedStyles: false,
    title: `${siteConfig.title} 站点图标`,
    idPrefix: "site-favicon",
  });
}
