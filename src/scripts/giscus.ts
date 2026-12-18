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

  const initialTheme = getCurrentTheme();
  let lastSentTheme: ThemeMode = initialTheme;
  let pendingTheme: ThemeMode | null = null;

  const postThemeToIframe = (theme: ThemeMode): boolean => {
    const iframe = container.querySelector<HTMLIFrameElement>(
      "iframe.giscus-frame",
    );
    if (!iframe?.contentWindow) {
      return false;
    }
    iframe.contentWindow.postMessage(
      createGiscusThemeMessage(theme),
      GISCUS_ORIGIN,
    );
    lastSentTheme = theme;
    return true;
  };

  const syncGiscusTheme = (event: Event) => {
    const detailTheme = (event as CustomEvent<{ theme?: unknown }>).detail
      ?.theme;
    const theme: ThemeMode =
      detailTheme === "dark" || detailTheme === "light"
        ? detailTheme
        : getCurrentTheme();
    if (!postThemeToIframe(theme)) {
      pendingTheme = theme;
    } else {
      pendingTheme = null;
    }
  };

  // Re-sync if the user toggled theme while the Giscus iframe was still booting
  const flushPendingTheme = (event: MessageEvent) => {
    if (event.origin !== GISCUS_ORIGIN) {
      return;
    }
    const targetTheme = pendingTheme ?? getCurrentTheme();
    if (targetTheme !== lastSentTheme) {
      if (postThemeToIframe(targetTheme)) {
        pendingTheme = null;
      }
    }
  };

  window.addEventListener("theme:change", syncGiscusTheme, { signal });
  window.addEventListener("message", flushPendingTheme, { signal });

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
  script.setAttribute("data-theme", initialTheme);

  container.appendChild(script);
}
