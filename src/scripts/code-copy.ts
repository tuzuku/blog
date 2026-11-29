let activeCopyController: AbortController | null = null;

const COPY_RESET_DELAY_MS = 2000;

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea selection copy
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);

  try {
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const execCopy = Reflect.get(document, "execCommand");
    if (typeof execCopy === "function") {
      return Boolean(execCopy.call(document, "copy"));
    }
    return false;
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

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
        if (!copied || signal.aborted) {
          return;
        }

        const labelEl = button.querySelector<HTMLElement>("[data-copy-label]");
        const existingTimer = timers.get(button);
        if (existingTimer !== undefined) {
          window.clearTimeout(existingTimer);
        }

        button.dataset.copied = "true";
        button.setAttribute("aria-label", "已复制代码");
        if (labelEl) {
          labelEl.textContent = "已复制";
        }

        const resetTimer = window.setTimeout(() => {
          if (signal.aborted) {
            return;
          }
          delete button.dataset.copied;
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
