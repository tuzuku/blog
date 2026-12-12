import { getCurrentTheme, type ThemeMode } from "./theme";

const THEME_STORAGE_KEY = "theme";
const LIGHT_PAPER_HEX = "#fcfbf9";
const DARK_PAPER_HEX = "#111110";

export type { ThemeMode };

let activeController: AbortController | null = null;

function readStoredTheme(): ThemeMode | null {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "dark" || stored === "light" ? stored : null;
  } catch {
    return null;
  }
}

function writeStoredTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

function syncThemeColorMeta(theme: ThemeMode): void {
  const themeMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (themeMeta) {
    themeMeta.content = theme === "dark" ? DARK_PAPER_HEX : LIGHT_PAPER_HEX;
  }
}

function syncThemeToggleButtons(theme: ThemeMode): void {
  const isDark = theme === "dark";
  const buttons = document.querySelectorAll<HTMLButtonElement>(
    "[data-theme-toggle]",
  );
  for (const button of buttons) {
    button.setAttribute("aria-pressed", String(isDark));
    button.setAttribute(
      "aria-label",
      isDark ? "切换到亮色主题" : "切换到暗色主题",
    );
    button.setAttribute("title", isDark ? "切换到亮色主题" : "切换到暗色主题");
  }
}

export function applyTheme(theme: ThemeMode, persist: boolean): void {
  const isDark = theme === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.dataset.theme = theme;
  syncThemeColorMeta(theme);
  if (persist) {
    writeStoredTheme(theme);
  }
  syncThemeToggleButtons(theme);
  window.dispatchEvent(new CustomEvent("theme:change", { detail: { theme } }));
}

function initMobileMenu(signal: AbortSignal): void {
  const toggleButton = document.querySelector<HTMLButtonElement>(
    "[data-mobile-menu-toggle]",
  );
  const mobileNav = document.getElementById("mobile-nav");
  const header = document.querySelector<HTMLElement>("[data-site-header]");
  if (!toggleButton || !mobileNav) {
    return;
  }

  const openIcon = toggleButton.querySelector<SVGElement>(
    "[data-mobile-menu-icon-open]",
  );
  const closeIcon = toggleButton.querySelector<SVGElement>(
    "[data-mobile-menu-icon-close]",
  );

  const isOpen = () => toggleButton.getAttribute("aria-expanded") === "true";

  const setOpen = (open: boolean) => {
    toggleButton.setAttribute("aria-expanded", String(open));
    toggleButton.setAttribute(
      "aria-label",
      open ? "关闭导航菜单" : "打开导航菜单",
    );
    mobileNav.hidden = !open;
    openIcon?.classList.toggle("hidden", open);
    closeIcon?.classList.toggle("hidden", !open);
  };

  setOpen(false);

  toggleButton.addEventListener(
    "click",
    () => {
      setOpen(!isOpen());
    },
    { signal },
  );

  mobileNav.addEventListener(
    "click",
    (event) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("a")) {
        setOpen(false);
      }
    },
    { signal },
  );

  // Close mobile menu when clicking outside the header or triggering search
  document.addEventListener(
    "click",
    (event) => {
      if (!isOpen()) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (
        target instanceof HTMLElement &&
        target.closest("[data-search-trigger], [data-search-open]")
      ) {
        setOpen(false);
        return;
      }
      if (header && !header.contains(target)) {
        setOpen(false);
      }
    },
    { signal },
  );

  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && isOpen()) {
        setOpen(false);
        toggleButton.focus();
      }
    },
    { signal },
  );

  const desktopQuery = window.matchMedia("(min-width: 768px)");
  desktopQuery.addEventListener(
    "change",
    (event) => {
      if (event.matches && isOpen()) {
        setOpen(false);
      }
    },
    { signal },
  );

  signal.addEventListener("abort", () => {
    setOpen(false);
  });
}

export function cleanupShellControls(): void {
  activeController?.abort();
  activeController = null;
}

function initAvatarInteraction(signal: AbortSignal): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  const avatarEl = document.querySelector<SVGSVGElement>(
    "[data-site-avatar] svg[data-wf-pack]",
  );
  if (!avatarEl) {
    return;
  }

  const pack = avatarEl.dataset.wfPack ?? "doodles";
  const host = avatarEl.closest("a") ?? avatarEl;

  const updatePointer = (event: Event) => {
    if (!(event instanceof PointerEvent)) {
      return;
    }
    const box = avatarEl.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) {
      return;
    }
    const nx = Math.max(
      -1,
      Math.min(1, ((event.clientX - box.left) / box.width - 0.5) * 2),
    );
    const ny = Math.max(
      -1,
      Math.min(1, ((event.clientY - box.top) / box.height - 0.5) * 2),
    );
    avatarEl.setAttribute("data-wf-tracking", "true");

    if (pack === "blocks") {
      avatarEl.style.setProperty("--wf-eye-x", `${(nx * 7.5).toFixed(2)}px`);
      avatarEl.style.setProperty("--wf-eye-y", `${(ny * 6.5).toFixed(2)}px`);
    } else if (pack === "stamps") {
      avatarEl.style.setProperty("--wf-gx", `${Math.round(nx) * 4}px`);
      avatarEl.style.setProperty("--wf-gy", `${Math.round(ny * 0.75) * 4}px`);
    } else if (pack === "pixels") {
      avatarEl.style.setProperty("--wf-shift-x", `${(nx * 4.0).toFixed(2)}px`);
      avatarEl.style.setProperty("--wf-shift-y", `${(ny * 3.0).toFixed(2)}px`);
      avatarEl.style.setProperty("--wf-tilt", `${(nx * 4.5).toFixed(2)}deg`);
    } else {
      avatarEl.style.setProperty("--wf-shift-x", `${(nx * 2.4).toFixed(2)}px`);
      avatarEl.style.setProperty("--wf-shift-y", `${(ny * 2.0).toFixed(2)}px`);
      avatarEl.style.setProperty("--wf-tilt", `${(nx * 5.5).toFixed(2)}deg`);
    }
  };

  const resetPointer = () => {
    avatarEl.removeAttribute("data-wf-tracking");
    for (const prop of [
      "--wf-eye-x",
      "--wf-eye-y",
      "--wf-gx",
      "--wf-gy",
      "--wf-shift-x",
      "--wf-shift-y",
      "--wf-tilt",
    ]) {
      avatarEl.style.removeProperty(prop);
    }
  };

  host.addEventListener("pointermove", updatePointer, { signal });
  host.addEventListener("pointerleave", resetPointer, { signal });
  host.addEventListener("pointercancel", resetPointer, { signal });
  signal.addEventListener("abort", resetPointer);
}

export function initShellControls(): void {
  cleanupShellControls();
  activeController = new AbortController();
  const { signal } = activeController;

  const currentTheme = getCurrentTheme();
  syncThemeColorMeta(currentTheme);
  syncThemeToggleButtons(currentTheme);

  const themeButtons = document.querySelectorAll<HTMLButtonElement>(
    "[data-theme-toggle]",
  );
  for (const button of themeButtons) {
    button.addEventListener(
      "click",
      () => {
        const nextTheme: ThemeMode =
          getCurrentTheme() === "dark" ? "light" : "dark";
        applyTheme(nextTheme, true);
      },
      { signal },
    );
  }

  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  mediaQuery.addEventListener(
    "change",
    (event) => {
      if (readStoredTheme() === null) {
        applyTheme(event.matches ? "dark" : "light", false);
      }
    },
    { signal },
  );

  initMobileMenu(signal);
  initAvatarInteraction(signal);
}
