import type { CatStageHandle } from "../lib/cat-scene/stage";
import { getCurrentTheme } from "./theme";

let stageModulePromise: Promise<
  typeof import("../lib/cat-scene/stage")
> | null = null;
let activeController: AbortController | null = null;
let activeStage: CatStageHandle | null = null;
let mountGeneration = 0;

export function cleanupCatChase(): void {
  mountGeneration += 1;
  activeController?.abort();
  activeController = null;
  activeStage?.dispose();
  activeStage = null;
}

export function initCatChase(): void {
  cleanupCatChase();

  const root = document.querySelector<HTMLElement>("[data-cat-chase-stage]");
  // Critical: bail out before dynamically importing Three.js on pages without the stage
  if (!root) {
    return;
  }

  const canvasHost = root.querySelector<HTMLElement>("[data-cat-canvas-host]");
  const fallback = root.querySelector<HTMLElement>("[data-cat-fallback]");
  const statusEl = root.querySelector<HTMLElement>("[data-cat-status]");
  const tossBtn = root.querySelector<HTMLButtonElement>("[data-cat-toss]");
  const duelBtn = root.querySelector<HTMLButtonElement>("[data-cat-duel]");
  const toggleBtn = root.querySelector<HTMLButtonElement>(
    "[data-cat-toggle-play]",
  );

  if (!canvasHost) {
    return;
  }

  activeController = new AbortController();
  const { signal } = activeController;
  const currentGeneration = mountGeneration;

  const updateToggleLabel = (paused: boolean): void => {
    if (!toggleBtn) return;
    toggleBtn.setAttribute("aria-pressed", paused ? "true" : "false");
    toggleBtn.textContent = paused ? "继续追打" : "暂停";
  };

  const mount = async (): Promise<void> => {
    let mountCatChaseStage: typeof import("../lib/cat-scene/stage")["mountCatChaseStage"];
    try {
      stageModulePromise ??= import("../lib/cat-scene/stage");
      mountCatChaseStage = (await stageModulePromise).mountCatChaseStage;
    } catch (error) {
      stageModulePromise = null;
      console.error("[cat-chase] Failed to load Three.js stage:", error);
      root.dataset.catStageState = "fallback";
      if (fallback) fallback.hidden = false;
      return;
    }

    if (
      signal.aborted ||
      currentGeneration !== mountGeneration ||
      !root.isConnected
    ) {
      return;
    }

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const handle = mountCatChaseStage({
      container: canvasHost,
      initialTheme: getCurrentTheme(),
      reducedMotion,
      onStatusChange: (status) => {
        if (statusEl && statusEl.textContent !== status.label) {
          statusEl.textContent = status.label;
        }
      },
    });

    if (!handle) {
      root.dataset.catStageState = "fallback";
      if (fallback) fallback.hidden = false;
      return;
    }

    activeStage = handle;
    root.dataset.catStageState = "ready";
    if (fallback) fallback.hidden = true;
    updateToggleLabel(handle.isPaused());

    window.addEventListener(
      "theme:change",
      () => {
        handle.setTheme(getCurrentTheme());
      },
      { signal },
    );

    tossBtn?.addEventListener(
      "click",
      () => {
        handle.tossRandomBall();
        updateToggleLabel(handle.isPaused());
      },
      { signal },
    );

    duelBtn?.addEventListener(
      "click",
      () => {
        handle.triggerDuel();
        updateToggleLabel(handle.isPaused());
      },
      { signal },
    );

    toggleBtn?.addEventListener(
      "click",
      () => {
        const nextPaused = !handle.isPaused();
        handle.setPaused(nextPaused);
        updateToggleLabel(nextPaused);
      },
      { signal },
    );
  };

  void mount();
}
