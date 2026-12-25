import type {
  CatStageHandle,
  CatStageStateSnapshot,
  CordFrameSnapshot,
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
  const cordOutline = root.querySelector<SVGPathElement>("[data-cord-outline]");
  const cordRope = root.querySelector<SVGPathElement>("[data-cord-rope]");
  const cordPendant = root.querySelector<SVGGElement>("[data-cord-pendant]");
  const cordHalo = root.querySelector<SVGCircleElement>("[data-cord-halo]");
  if (!canvasHost) {
    return;
  }

  activeController = new AbortController();
  const { signal } = activeController;
  const currentGeneration = mountGeneration;

  const REST_CORD_LEN = 116;
  const MAX_EXTRA_PULL = 72;

  const syncCordVisuals = (frame: CordFrameSnapshot): void => {
    const length = REST_CORD_LEN + frame.cordPull * MAX_EXTRA_PULL;
    const swayPx = Math.sin(frame.cordSway) * length * 0.72;
    const tipX = 60 + swayPx;
    const tipY = Math.max(72, Math.min(220, length));
    const ctrlX = 60 + swayPx * 0.42;
    const ctrlY = tipY * 0.54;
    const pathD = `M 60 0 Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)}`;

    cordOutline?.setAttribute("d", pathD);
    cordRope?.setAttribute("d", pathD);

    const rotDeg = ((frame.cordSway * 180) / Math.PI) * 0.72;
    const pendantScale = 1 + frame.cordHoverGlow * 0.08;
    cordPendant?.setAttribute(
      "transform",
      `translate(${tipX.toFixed(1)} ${tipY.toFixed(1)}) rotate(${rotDeg.toFixed(1)}) scale(${pendantScale.toFixed(3)})`,
    );

    if (cordHalo) {
      cordHalo.setAttribute("cx", tipX.toFixed(1));
      cordHalo.setAttribute("cy", (tipY + 15).toFixed(1));
      const baseOpacity =
        frame.lampGlow < 0.5 ? (1 - frame.lampGlow * 2) * 0.48 : 0.1;
      const opacity = Math.min(0.85, baseOpacity + frame.cordHoverGlow * 0.34);
      cordHalo.setAttribute("opacity", opacity.toFixed(2));
      cordHalo.setAttribute("r", (32 + frame.cordHoverGlow * 8).toFixed(1));
    }
  };

  const syncStageSnapshot = (snapshot: CatStageStateSnapshot): void => {
    const isOn = snapshot.lampPhase === "on";
    root.dataset.lampState = snapshot.lampPhase;
    root.dataset.tabbyState = snapshot.tabbyPhase;
    root.dataset.blueState = snapshot.bluePhase;

    if (pullTrigger) {
      pullTrigger.setAttribute("aria-pressed", String(isOn));
      pullTrigger.setAttribute(
        "aria-label",
        isOn ? "拉下复古台灯拉绳关灯" : "轻轻拉下复古台灯拉绳开灯",
      );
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
      onCordFrame: syncCordVisuals,
    });

    if (!handle) {
      root.dataset.catStageState = "fallback";
      if (fallback) fallback.hidden = false;
      return;
    }

    activeStage = handle;
    root.dataset.catStageState = "ready";
    if (fallback) fallback.hidden = true;

    if (pullTrigger) {
      let dragging = false;
      let activeId: number | null = null;
      let startX = 0;
      let startY = 0;
      let moved = 0;
      let handledPointer = false;

      pullTrigger.addEventListener(
        "pointerenter",
        () => {
          handle.setCordHover(true);
        },
        { signal },
      );

      pullTrigger.addEventListener(
        "pointerleave",
        () => {
          if (!dragging) handle.setCordHover(false);
        },
        { signal },
      );

      pullTrigger.addEventListener(
        "pointerdown",
        (event: PointerEvent) => {
          if (event.button !== 0) return;
          dragging = true;
          activeId = event.pointerId;
          startX = event.clientX;
          startY = event.clientY;
          moved = 0;
          handledPointer = true;
          pullTrigger.dataset.dragging = "true";
          handle.setCordHover(true);
          handle.beginCordDrag();
          try {
            pullTrigger.setPointerCapture(event.pointerId);
          } catch {
            // Ignore synthetic events
          }
        },
        { signal },
      );

      pullTrigger.addEventListener(
        "pointermove",
        (event: PointerEvent) => {
          if (!dragging || event.pointerId !== activeId) return;
          const dx = event.clientX - startX;
          const dy = event.clientY - startY;
          moved = Math.max(moved, Math.hypot(dx, dy));
          const pullNorm = Math.max(0, dy / 76);
          const lateral = Math.max(-0.26, Math.min(0.26, dx / 180));
          handle.moveCordDrag(pullNorm, lateral);
        },
        { signal },
      );

      const finishCordPointer = (event: PointerEvent): void => {
        if (!dragging || event.pointerId !== activeId) return;
        dragging = false;
        activeId = null;
        delete pullTrigger.dataset.dragging;
        handle.endCordDrag(moved < 10);
        try {
          if (pullTrigger.hasPointerCapture(event.pointerId)) {
            pullTrigger.releasePointerCapture(event.pointerId);
          }
        } catch {
          // Ignore
        }
      };

      pullTrigger.addEventListener("pointerup", finishCordPointer, { signal });
      pullTrigger.addEventListener("pointercancel", finishCordPointer, {
        signal,
      });

      pullTrigger.addEventListener(
        "click",
        () => {
          if (handledPointer) {
            handledPointer = false;
            return;
          }
          handle.pullLampCord();
        },
        { signal },
      );
    }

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
