const THEME_STORAGE_KEY = "theme";

export type ThemeMode = "light" | "dark";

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

function getCurrentTheme(): ThemeMode {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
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
  if (!toggleButton || !mobileNav) {
    return;
  }

  const setOpen = (open: boolean) => {
    toggleButton.setAttribute("aria-expanded", String(open));
    toggleButton.setAttribute(
      "aria-label",
      open ? "关闭导航菜单" : "打开导航菜单",
    );
    mobileNav.hidden = !open;
  };

  setOpen(false);

  toggleButton.addEventListener(
    "click",
    () => {
      const isExpanded = toggleButton.getAttribute("aria-expanded") === "true";
      setOpen(!isExpanded);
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

  document.addEventListener(
    "keydown",
    (event) => {
      if (
        event.key === "Escape" &&
        toggleButton.getAttribute("aria-expanded") === "true"
      ) {
        setOpen(false);
        toggleButton.focus();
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

export function initShellControls(): void {
  cleanupShellControls();
  activeController = new AbortController();
  const { signal } = activeController;

  syncThemeToggleButtons(getCurrentTheme());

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
}
