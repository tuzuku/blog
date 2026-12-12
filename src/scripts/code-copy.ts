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

  const buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-code-copy]"),
  );
  if (buttons.length === 0) {
    return;
  }

  const timers = new Map<HTMLButtonElement, number>();

  signal.addEventListener("abort", () => {
    for (const timerId of timers.values()) {
      window.clearTimeout(timerId);
    }
    timers.clear();
  });

  for (const button of buttons) {
    button.addEventListener(
      "click",
      async () => {
        const block = button.closest<HTMLElement>("[data-code-block]");
        const codeEl = block?.querySelector<HTMLElement>("pre code");
        const codeText = codeEl?.textContent ?? "";
        if (!codeText) {
          return;
        }

        const copied = await copyTextToClipboard(codeText);
        if (signal.aborted) {
          return;
        }

        const labelEl = button.querySelector<HTMLElement>("[data-copy-label]");
        const existingTimer = timers.get(button);
        if (existingTimer !== undefined) {
          window.clearTimeout(existingTimer);
        }

        if (copied) {
          delete button.dataset.copyError;
          button.dataset.copied = "true";
          button.setAttribute("aria-label", "已复制代码");
          if (labelEl) {
            labelEl.textContent = "已复制";
          }
        } else {
          delete button.dataset.copied;
          button.dataset.copyError = "true";
          button.setAttribute("aria-label", "复制代码失败");
          if (labelEl) {
            labelEl.textContent = "复制失败";
          }
        }

        const resetTimer = window.setTimeout(() => {
          if (signal.aborted) {
            return;
          }
          delete button.dataset.copied;
          delete button.dataset.copyError;
          button.setAttribute("aria-label", "复制代码");
          if (labelEl) {
            labelEl.textContent = "复制";
          }
          timers.delete(button);
        }, COPY_RESET_DELAY_MS);

        timers.set(button, resetTimer);
      },
      { signal },
    );
  }
}
