import {
  createGiscusThemeMessage,
  GISCUS_FORWARDED_ATTRIBUTES,
  GISCUS_ORIGIN,
  GISCUS_SCRIPT_SRC,
} from "../lib/giscus";
import { getCurrentTheme, type ThemeMode } from "./theme";

const REQUIRED_GISCUS_ATTRIBUTES = [
  "data-repo",
  "data-repo-id",
  "data-category",
  "data-category-id",
] as const;

let activeGiscusController: AbortController | null = null;

export function cleanupGiscus(): void {
  activeGiscusController?.abort();
  activeGiscusController = null;
}

export function initGiscus(): void {
  cleanupGiscus();

  const container = document.querySelector<HTMLElement>(
    "[data-giscus-container]",
  );
  if (!container) {
    return;
  }

  for (const attr of REQUIRED_GISCUS_ATTRIBUTES) {
    if (!container.getAttribute(attr)?.trim()) {
      return;
    }
  }

  activeGiscusController = new AbortController();
  const { signal } = activeGiscusController;

  const syncGiscusTheme = (event: Event) => {
    const detailTheme = (event as CustomEvent<{ theme?: unknown }>).detail
      ?.theme;
    const theme: ThemeMode =
      detailTheme === "dark" || detailTheme === "light"
        ? detailTheme
        : getCurrentTheme();
    const iframe = container.querySelector<HTMLIFrameElement>(
      "iframe.giscus-frame",
    );
    iframe?.contentWindow?.postMessage(
      createGiscusThemeMessage(theme),
      GISCUS_ORIGIN,
    );
  };

  window.addEventListener("theme:change", syncGiscusTheme, { signal });

  if (container.dataset.giscusMounted === "true") {
    return;
  }

  container.dataset.giscusMounted = "true";
  container.replaceChildren();

  const script = document.createElement("script");
  script.src = GISCUS_SCRIPT_SRC;
  script.async = true;
  script.crossOrigin = "anonymous";

  for (const attr of GISCUS_FORWARDED_ATTRIBUTES) {
    const value = container.getAttribute(attr);
    if (value !== null) {
      script.setAttribute(attr, value);
    }
  }
  script.setAttribute("data-theme", getCurrentTheme());

  container.appendChild(script);
}
