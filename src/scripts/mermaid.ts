import type { MermaidConfig } from "mermaid";
import { getCurrentTheme, type ThemeMode } from "./theme";

let mermaidModulePromise: Promise<typeof import("mermaid")> | null = null;
let activeMermaidController: AbortController | null = null;
let renderGeneration = 0;

function buildMermaidConfig(theme: ThemeMode): MermaidConfig {
  const fontFamily =
    'ui-sans-serif, -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

  if (theme === "dark") {
    return {
      startOnLoad: false,
      securityLevel: "strict",
      theme: "dark",
      fontFamily,
      flowchart: {
        useMaxWidth: true,
        htmlLabels: true,
        nodeSpacing: 44,
        rankSpacing: 52,
        padding: 16,
        wrappingWidth: 260,
      },
      sequence: {
        useMaxWidth: true,
        actorMargin: 44,
        messageMargin: 36,
      },
      themeVariables: {
        darkMode: true,
        fontSize: "14px",
        background: "#161513",
        primaryColor: "#1f1e1b",
        primaryTextColor: "#ecebe8",
        primaryBorderColor: "#d48464",
        lineColor: "#8a8880",
        secondaryColor: "#1a1917",
        tertiaryColor: "#111110",
        actorBkg: "#1f1e1b",
        actorBorder: "#d48464",
        actorTextColor: "#ecebe8",
        signalColor: "#c4c2bc",
        signalTextColor: "#ecebe8",
        labelBoxBkgColor: "#161513",
        labelBoxBorderColor: "#262522",
        labelTextColor: "#ecebe8",
        fontFamily,
      },
    };
  }

  return {
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    fontFamily,
    flowchart: {
      useMaxWidth: true,
      htmlLabels: true,
      nodeSpacing: 44,
      rankSpacing: 52,
      padding: 16,
      wrappingWidth: 260,
    },
    sequence: {
      useMaxWidth: true,
      actorMargin: 44,
      messageMargin: 36,
    },
    themeVariables: {
      darkMode: false,
      fontSize: "14px",
      background: "#f7f5f1",
      primaryColor: "#ffffff",
      primaryTextColor: "#18181b",
      primaryBorderColor: "#9f4a2d",
      lineColor: "#71717a",
      secondaryColor: "#f4f2ee",
      tertiaryColor: "#fcfbf9",
      actorBkg: "#ffffff",
      actorBorder: "#9f4a2d",
      actorTextColor: "#18181b",
      signalColor: "#18181b",
      signalTextColor: "#18181b",
      labelBoxBkgColor: "#f4f2ee",
      labelBoxBorderColor: "#e7e5e0",
      labelTextColor: "#18181b",
      fontFamily,
    },
  };
}

async function renderDiagrams(
  diagrams: readonly HTMLElement[],
  generation: number,
  signal: AbortSignal,
): Promise<void> {
  if (diagrams.length === 0 || signal.aborted) {
    return;
  }

  let mermaid: typeof import("mermaid")["default"];
  try {
    mermaidModulePromise ??= import("mermaid");
    mermaid = (await mermaidModulePromise).default;
  } catch (error) {
    mermaidModulePromise = null;
    console.error("[mermaid] Failed to load Mermaid module:", error);
    return;
  }
  if (signal.aborted || generation !== renderGeneration) {
    return;
  }

  const theme = getCurrentTheme();
  mermaid.initialize(buildMermaidConfig(theme));

  for (let index = 0; index < diagrams.length; index += 1) {
    if (signal.aborted || generation !== renderGeneration) {
      return;
    }

    const container = diagrams[index];
    if (!container?.isConnected) {
      continue;
    }

    const source = container.dataset.mermaidSource;
    if (!source) {
      continue;
    }

    const uniqueId = `mermaid-svg-${generation}-${index}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const { svg, bindFunctions } = await mermaid.render(uniqueId, source);
      if (
        signal.aborted ||
        generation !== renderGeneration ||
        !container.isConnected
      ) {
        return;
      }

      container.innerHTML = svg;
      bindFunctions?.(container);
      container.dataset.mermaidTheme = theme;
      container.dataset.mermaidRendered = "true";
      delete container.dataset.mermaidError;
    } catch (error) {
      document.getElementById(`d${uniqueId}`)?.remove();
      console.error("[mermaid] Failed to render diagram:", error);
      container.dataset.mermaidError = "true";
    }
  }
}

export function cleanupMermaidDiagrams(): void {
  renderGeneration += 1;
  activeMermaidController?.abort();
  activeMermaidController = null;
}

export function initMermaidDiagrams(): void {
  cleanupMermaidDiagrams();
  activeMermaidController = new AbortController();
  const { signal } = activeMermaidController;

  const diagrams = Array.from(
    document.querySelectorAll<HTMLElement>("[data-mermaid-diagram]"),
  );
  // Critical: bail out before calling import("mermaid") on pages with no diagrams
  if (diagrams.length === 0) {
    return;
  }

  const triggerRender = () => {
    renderGeneration += 1;
    const currentGeneration = renderGeneration;
    void renderDiagrams(diagrams, currentGeneration, signal);
  };

  triggerRender();

  window.addEventListener("theme:change", triggerRender, { signal });
}
