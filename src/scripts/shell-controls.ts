import { getCurrentTheme, type ThemeMode } from "./theme";

const THEME_STORAGE_KEY = "theme";
const LIGHT_PAPER_HEX = "#fefefc";
const DARK_PAPER_HEX = "#111110";

export type { ThemeMode };

let activeController: AbortController | null = null;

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

export function cleanupShellControls(): void {
  activeController?.abort();
  activeController = null;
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
}
