import type {
  CatStageHandle,
  CatStageStateSnapshot,
} from "../lib/cat-scene/stage";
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
  const pullTrigger = root.querySelector<HTMLButtonElement>(
    "[data-lamp-pull-trigger]",
  );
  const aboutPanel = root.querySelector<HTMLElement>("[data-about-me-panel]");
  const aboutLinks = root.querySelectorAll<HTMLAnchorElement>(
    "[data-about-me-link]",
  );
  if (!canvasHost) {
    return;
  }

  activeController = new AbortController();
  const { signal } = activeController;
  const currentGeneration = mountGeneration;

  const syncStageSnapshot = (snapshot: CatStageStateSnapshot): void => {
    const isOn = snapshot.lampPhase === "on";
    root.dataset.lampState = snapshot.lampPhase;
    root.dataset.tabbyState = snapshot.tabbyPhase;
    root.dataset.blueState = snapshot.bluePhase;

    const xPct = Math.min(86, Math.max(14, snapshot.cordTipScreenX * 100));
    const yPct = Math.min(
      84,
      Math.max(20, (1 - snapshot.cordTipScreenY) * 100),
    );
    root.style.setProperty("--cord-x", `${xPct.toFixed(2)}%`);
    root.style.setProperty("--cord-y", `${yPct.toFixed(2)}%`);

    if (pullTrigger) {
      pullTrigger.setAttribute("aria-pressed", String(isOn));
      pullTrigger.setAttribute(
        "aria-label",
        isOn ? "拉下台灯拉绳关灯" : "拉下台灯拉绳开灯",
      );
    }

    if (aboutPanel) {
      aboutPanel.setAttribute("aria-hidden", String(!isOn));
    }
    for (const link of aboutLinks) {
      link.tabIndex = isOn ? 0 : -1;
    }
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
      onStateChange: syncStageSnapshot,
    });

    if (!handle) {
      root.dataset.catStageState = "fallback";
      if (fallback) fallback.hidden = false;
      return;
    }

    activeStage = handle;
    root.dataset.catStageState = "ready";
    if (fallback) fallback.hidden = true;

    pullTrigger?.addEventListener(
      "click",
      () => {
        handle.pullLampCord();
      },
      { signal },
    );

    window.addEventListener(
      "theme:change",
      () => {
        handle.setTheme(getCurrentTheme());
      },
      { signal },
    );
  };

  void mount();
}
