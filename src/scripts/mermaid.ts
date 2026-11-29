import type { MermaidConfig } from "mermaid";

type MermaidThemeMode = "light" | "dark";

let mermaidModulePromise: Promise<typeof import("mermaid")> | null = null;
let activeMermaidController: AbortController | null = null;
let renderGeneration = 0;

function getCurrentTheme(): MermaidThemeMode {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function buildMermaidConfig(theme: MermaidThemeMode): MermaidConfig {
  const fontFamily =
    'ui-sans-serif, -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

  if (theme === "dark") {
    return {
      startOnLoad: false,
      securityLevel: "strict",
      theme: "dark",
      fontFamily,
      themeVariables: {
        darkMode: true,
        background: "#201f1d",
        primaryColor: "#2c2926",
        primaryTextColor: "#ece8e0",
        primaryBorderColor: "#d97a57",
        lineColor: "#a39c92",
        secondaryColor: "#282522",
        tertiaryColor: "#161615",
        actorBkg: "#2c2926",
        actorBorder: "#d97a57",
        actorTextColor: "#ece8e0",
        signalColor: "#ece8e0",
        signalTextColor: "#ece8e0",
        labelBoxBkgColor: "#201f1d",
        labelBoxBorderColor: "#2e2c29",
        labelTextColor: "#ece8e0",
        fontFamily,
      },
    };
  }

  return {
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    fontFamily,
    themeVariables: {
      darkMode: false,
      background: "#f3f0ea",
      primaryColor: "#faf9f6",
      primaryTextColor: "#1f1d1a",
      primaryBorderColor: "#b85636",
      lineColor: "#5c564e",
      secondaryColor: "#efeae0",
      tertiaryColor: "#f3f0ea",
      actorBkg: "#faf9f6",
      actorBorder: "#b85636",
      actorTextColor: "#1f1d1a",
      signalColor: "#1f1d1a",
      signalTextColor: "#1f1d1a",
      labelBoxBkgColor: "#f3f0ea",
      labelBoxBorderColor: "#e5dfd5",
      labelTextColor: "#1f1d1a",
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
