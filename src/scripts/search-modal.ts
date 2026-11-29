interface PagefindResultData {
  url: string;
  excerpt: string;
  meta?: {
    title?: string;
    type?: string;
    [key: string]: string | undefined;
  };
}

interface PagefindSearchResult {
  id: string;
  data: () => Promise<PagefindResultData>;
}

interface PagefindSearchResponse {
  results: PagefindSearchResult[];
}

interface PagefindModule {
  init?: () => Promise<void>;
  search: (query: string) => Promise<PagefindSearchResponse>;
}

const MAX_RESULTS = 10;
const DEBOUNCE_MS = 120;
const IDLE_STATUS = "输入关键词检索已发布文章与动态";
const LOADING_STATUS = "正在检索…";
const UNAVAILABLE_STATUS =
  "当前尚未生成搜索索引，请先执行 pnpm build 后在预览或生产环境中使用搜索。";

let activeController: AbortController | null = null;
let pagefindPromise: Promise<PagefindModule | null> | null = null;

function isApplePlatform(): boolean {
  const platform =
    typeof navigator !== "undefined"
      ? `${navigator.platform ?? ""} ${navigator.userAgent ?? ""}`
      : "";
  return /(Mac|iPhone|iPad|iPod)/i.test(platform);
}

function loadPagefind(): Promise<PagefindModule | null> {
  if (!pagefindPromise) {
    pagefindPromise = (async () => {
      try {
        const pagefindUrl = "/pagefind/pagefind.js";
        const mod = (await import(
          /* @vite-ignore */ pagefindUrl
        )) as PagefindModule;
        if (typeof mod?.search !== "function") {
          pagefindPromise = null;
          return null;
        }
        if (typeof mod.init === "function") {
          await mod.init();
        }
        return mod;
      } catch {
        pagefindPromise = null;
        return null;
      }
    })();
  }
  return pagefindPromise;
}

function resolveResultType(item: PagefindResultData): "文章" | "动态" {
  const metaType = item.meta?.type?.trim();
  if (metaType === "文章" || metaType === "动态") {
    return metaType;
  }
  return item.url.startsWith("/memos") ? "动态" : "文章";
}

function formatDisplayPath(url: string): string {
  if (url === "/") {
    return "/";
  }
  return url.replace(/\/+$/, "");
}

function appendSafeExcerptNodes(parent: Node, sourceNode: Node): void {
  for (const child of Array.from(sourceNode.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      parent.appendChild(document.createTextNode(child.textContent ?? ""));
    } else if (child instanceof HTMLElement) {
      if (child.tagName === "MARK") {
        const mark = document.createElement("mark");
        appendSafeExcerptNodes(mark, child);
        parent.appendChild(mark);
      } else {
        appendSafeExcerptNodes(parent, child);
      }
    }
  }
}

function buildExcerptFragment(excerptHtml: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  if (!excerptHtml) {
    return fragment;
  }
  const parsed = new DOMParser().parseFromString(excerptHtml, "text/html");
  appendSafeExcerptNodes(fragment, parsed.body);
  return fragment;
}

function createResultItemElement(
  item: PagefindResultData,
  onSelect: () => void,
  signal: AbortSignal,
): HTMLLIElement {
  const resultType = resolveResultType(item);
  const title =
    item.meta?.title?.trim() || (resultType === "动态" ? "动态" : item.url);

  const li = document.createElement("li");

  const link = document.createElement("a");
  link.href = item.url;
  link.dataset.searchResultLink = "";
  link.className =
    "group block rounded-lg border border-border bg-surface/40 p-3.5 transition-colors hover:border-accent/50 hover:bg-surface focus-visible:border-accent focus-visible:bg-surface";
  link.addEventListener("click", onSelect, { signal });

  const headerRow = document.createElement("div");
  headerRow.className = "flex items-center gap-2";

  const badge = document.createElement("span");
  badge.dataset.searchResultType = resultType;
  badge.textContent = resultType;
  badge.className =
    resultType === "文章"
      ? "inline-flex shrink-0 items-center rounded bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-medium text-accent"
      : "inline-flex shrink-0 items-center rounded border border-border bg-paper px-2 py-0.5 font-mono text-[11px] font-medium text-ink-muted";

  const titleEl = document.createElement("span");
  titleEl.dataset.searchResultTitle = "";
  titleEl.textContent = title;
  titleEl.className =
    "min-w-0 flex-1 truncate font-serif text-base font-medium text-ink transition-colors group-hover:text-accent";

  const pathEl = document.createElement("span");
  pathEl.textContent = formatDisplayPath(item.url);
  pathEl.className =
    "hidden shrink-0 font-mono text-[11px] text-ink-muted sm:inline";

  headerRow.append(badge, titleEl, pathEl);
  link.appendChild(headerRow);

  if (item.excerpt) {
    const excerptEl = document.createElement("p");
    excerptEl.dataset.searchResultExcerpt = "";
    excerptEl.className =
      "search-excerpt mt-2 text-sm leading-relaxed text-ink-muted";
    excerptEl.appendChild(buildExcerptFragment(item.excerpt));
    link.appendChild(excerptEl);
  }

  li.appendChild(link);
  return li;
}

export function cleanupSearchModal(): void {
  activeController?.abort();
  activeController = null;
}

export function initSearchModal(): void {
  cleanupSearchModal();
  activeController = new AbortController();
  const { signal } = activeController;

  const shortcutLabel = isApplePlatform() ? "⌘K" : "Ctrl K";
  const shortcutHints = document.querySelectorAll<HTMLElement>(
    "[data-search-shortcut]",
  );
  for (const hint of shortcutHints) {
    hint.textContent = shortcutLabel;
  }

  const dialog = document.querySelector<HTMLDialogElement>(
    "[data-search-dialog]",
  );
  const input = dialog?.querySelector<HTMLInputElement>("[data-search-input]");
  const statusEl = dialog?.querySelector<HTMLElement>("[data-search-status]");
  const resultsEl = dialog?.querySelector<HTMLUListElement>(
    "[data-search-results]",
  );
  const closeButton = dialog?.querySelector<HTMLButtonElement>(
    "[data-search-close]",
  );
  const clearButton = dialog?.querySelector<HTMLButtonElement>(
    "[data-search-clear]",
  );

  if (!dialog || !input || !statusEl || !resultsEl) {
    return;
  }

  let debounceTimer: number | null = null;
  let searchSequence = 0;
  let isComposing = false;
  let lastFocusedElement: HTMLElement | null = null;
  let skipFocusRestore = false;

  const clearDebounce = () => {
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  };

  const syncClearButton = () => {
    if (clearButton) {
      clearButton.hidden = input.value.length === 0;
    }
  };

  const resetToIdle = () => {
    clearDebounce();
    searchSequence += 1;
    resultsEl.replaceChildren();
    statusEl.textContent = IDLE_STATUS;
    syncClearButton();
  };

  const closeModal = (restoreFocus = true) => {
    clearDebounce();
    skipFocusRestore = !restoreFocus;
    if (dialog.open) {
      dialog.close();
    }
  };

  const runSearch = async (rawQuery: string) => {
    const query = rawQuery.trim();
    if (!query) {
      resetToIdle();
      return;
    }

    const seq = ++searchSequence;
    statusEl.textContent = LOADING_STATUS;

    const pagefind = await loadPagefind();
    if (signal.aborted || seq !== searchSequence || !dialog.open) {
      return;
    }

    if (!pagefind) {
      resultsEl.replaceChildren();
      statusEl.textContent = UNAVAILABLE_STATUS;
      return;
    }

    try {
      const response = await pagefind.search(query);
      if (signal.aborted || seq !== searchSequence || !dialog.open) {
        return;
      }

      const items = await Promise.all(
        response.results.slice(0, MAX_RESULTS).map((result) => result.data()),
      );
      if (signal.aborted || seq !== searchSequence || !dialog.open) {
        return;
      }

      resultsEl.replaceChildren();
      if (items.length === 0) {
        statusEl.textContent = `未找到与「${query}」相关的内容`;
        return;
      }

      const totalCount = response.results.length;
      statusEl.textContent =
        totalCount > items.length
          ? `找到 ${totalCount} 条结果，显示前 ${items.length} 条`
          : `找到 ${totalCount} 条相关结果`;

      const fragment = document.createDocumentFragment();
      for (const item of items) {
        fragment.appendChild(
          createResultItemElement(item, () => closeModal(false), signal),
        );
      }
      resultsEl.appendChild(fragment);
    } catch {
      if (signal.aborted || seq !== searchSequence || !dialog.open) {
        return;
      }
      resultsEl.replaceChildren();
      statusEl.textContent = UNAVAILABLE_STATUS;
    }
  };

  const scheduleSearch = (rawQuery: string) => {
    clearDebounce();
    const query = rawQuery.trim();
    if (!query) {
      resetToIdle();
      return;
    }
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      void runSearch(query);
    }, DEBOUNCE_MS);
  };

  const openModal = () => {
    if (dialog.open) {
      input.focus();
      return;
    }
    lastFocusedElement =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    dialog.showModal();
    syncClearButton();
    input.focus();
    input.select();

    // Pre-warm Pagefind index lazily on modal open
    void loadPagefind();

    if (input.value.trim().length > 0) {
      void runSearch(input.value);
    } else {
      statusEl.textContent = IDLE_STATUS;
    }
  };

  const triggerButtons = document.querySelectorAll<HTMLButtonElement>(
    "[data-search-trigger]",
  );
  for (const button of triggerButtons) {
    button.addEventListener("click", openModal, { signal });
  }

  closeButton?.addEventListener("click", () => closeModal(), { signal });

  clearButton?.addEventListener(
    "click",
    () => {
      input.value = "";
      resetToIdle();
      input.focus();
    },
    { signal },
  );

  dialog.addEventListener(
    "click",
    (event) => {
      if (event.target === dialog) {
        closeModal();
      }
    },
    { signal },
  );

  dialog.addEventListener(
    "close",
    () => {
      clearDebounce();
      if (!skipFocusRestore && lastFocusedElement?.isConnected) {
        lastFocusedElement.focus();
      }
      skipFocusRestore = false;
      lastFocusedElement = null;
    },
    { signal },
  );

  input.addEventListener(
    "compositionstart",
    () => {
      isComposing = true;
    },
    { signal },
  );

  input.addEventListener(
    "compositionend",
    () => {
      isComposing = false;
      syncClearButton();
      scheduleSearch(input.value);
    },
    { signal },
  );

  input.addEventListener(
    "input",
    () => {
      syncClearButton();
      if (!isComposing) {
        scheduleSearch(input.value);
      }
    },
    { signal },
  );

  dialog.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && !isComposing && !event.isComposing) {
        event.preventDefault();
        closeModal();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
        return;
      }
      const links = Array.from(
        resultsEl.querySelectorAll<HTMLAnchorElement>(
          "[data-search-result-link]",
        ),
      );
      if (links.length === 0) {
        return;
      }

      const active = document.activeElement;
      const currentIndex =
        active instanceof HTMLAnchorElement ? links.indexOf(active) : -1;

      if (event.key === "ArrowDown") {
        event.preventDefault();
        const nextIndex =
          currentIndex < 0 ? 0 : Math.min(currentIndex + 1, links.length - 1);
        links[nextIndex]?.focus();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        if (currentIndex <= 0) {
          input.focus();
        } else {
          links[currentIndex - 1]?.focus();
        }
      }
    },
    { signal },
  );

  document.addEventListener(
    "keydown",
    (event) => {
      if (
        !event.repeat &&
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        if (dialog.open) {
          closeModal();
        } else {
          openModal();
        }
      }
    },
    { signal },
  );

  signal.addEventListener("abort", () => {
    searchSequence += 1;
    closeModal(false);
  });
}
