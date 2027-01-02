import { copyTextToClipboard } from "./clipboard";

let activeCopyController: AbortController | null = null;

const COPY_RESET_DELAY_MS = 2000;

export function cleanupCodeCopy(): void {
  activeCopyController?.abort();
  activeCopyController = null;
}

export function initCodeCopy(): void {
  cleanupCodeCopy();
  activeCopyController = new AbortController();
  const { signal } = activeCopyController;

  for (const block of document.querySelectorAll("[data-code-block]")) {
    const button = block.querySelector<HTMLButtonElement>("[data-code-copy]");
    const status = block.querySelector("[data-copy-label]");
    const code = block.querySelector("pre code");
    if (!button || !status || !code) continue;

    let resetTimer: number | undefined;
    signal.addEventListener("abort", () => window.clearTimeout(resetTimer));
    button.addEventListener(
      "click",
      async () => {
        const copied = await copyTextToClipboard(code.textContent ?? "");
        if (signal.aborted) return;

        window.clearTimeout(resetTimer);
        if (!copied) {
          delete button.dataset.copied;
          status.textContent = "复制失败，请手动选择代码";
          return;
        }

        button.dataset.copied = "true";
        status.textContent = "已复制";
        resetTimer = window.setTimeout(() => {
          delete button.dataset.copied;
          status.textContent = "";
        }, COPY_RESET_DELAY_MS);
      },
      { signal },
    );
  }
}
