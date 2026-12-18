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
const IDLE_STATUS = "输入关键词搜索";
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

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName;
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true;
  }
  return target.isContentEditable;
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

function resolveResultType(item: PagefindResultData): string {
  return item.meta?.type?.trim() || "文章";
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
  index: number,
  onSelect: () => void,
  onHover: (idx: number) => void,
  signal: AbortSignal,
): HTMLLIElement {
  const resultType = resolveResultType(item);
  const targetUrl = formatDisplayPath(item.url);
  const title = item.meta?.title?.trim() || targetUrl;

  const li = document.createElement("li");

  const link = document.createElement("a");
  link.href = targetUrl;
  link.dataset.searchResultLink = "";
  link.dataset.active = index === 0 ? "true" : "false";
  link.className =
    "group block rounded-md px-3 py-2.5 transition-colors hover:bg-surface focus-visible:bg-surface";
  link.addEventListener("click", onSelect, { signal });
  link.addEventListener("mouseenter", () => onHover(index), { signal });

  const metaRow = document.createElement("div");
  metaRow.className = "flex items-center justify-between gap-2";

  const metaLeft = document.createElement("div");
  metaLeft.className = "flex min-w-0 items-center gap-2";

  const badge = document.createElement("span");
  badge.dataset.searchResultType = resultType;
  badge.textContent = resultType;
  badge.className =
    resultType === "文章"
      ? "shrink-0 font-mono text-[11px] font-medium text-accent"
      : "shrink-0 font-mono text-[11px] text-ink-muted";

  const pathEl = document.createElement("span");
  pathEl.textContent = targetUrl;
  pathEl.className = "truncate font-mono text-[11px] text-ink-faint";

  metaLeft.append(badge, pathEl);

  const enterHint = document.createElement("span");
  enterHint.dataset.searchEnterHint = "";
  enterHint.setAttribute("aria-hidden", "true");
  enterHint.textContent = "↵";
  enterHint.className = "shrink-0 font-mono text-[11px] text-ink-faint";

  metaRow.append(metaLeft, enterHint);

  const titleEl = document.createElement("div");
  titleEl.dataset.searchResultTitle = "";
  titleEl.textContent = title;
  titleEl.className =
    "mt-1 text-[15px] leading-snug font-medium tracking-[-0.01em] text-ink transition-colors group-hover:text-accent";

  link.append(metaRow, titleEl);

  if (item.excerpt) {
    const excerptEl = document.createElement("p");
    excerptEl.dataset.searchResultExcerpt = "";
    excerptEl.className =
      "search-excerpt mt-1 line-clamp-2 text-[13.5px] leading-relaxed text-ink-muted";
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
  const quickNavEl = dialog?.querySelector<HTMLElement>(
    "[data-search-quick-nav]",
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
  let activeIndex = -1;

  const getResultLinks = (): HTMLAnchorElement[] =>
    Array.from(
      resultsEl.querySelectorAll<HTMLAnchorElement>(
        "[data-search-result-link]",
      ),
    );

  const setActiveIndex = (nextIndex: number, scrollIntoView = false) => {
    const links = getResultLinks();
    if (links.length === 0) {
      activeIndex = -1;
      return;
    }
    const normalized =
      ((nextIndex % links.length) + links.length) % links.length;
    activeIndex = normalized;

    for (let i = 0; i < links.length; i += 1) {
      const link = links[i];
      if (!link) continue;
      link.dataset.active = i === activeIndex ? "true" : "false";
    }

    if (scrollIntoView) {
      links[activeIndex]?.scrollIntoView({ block: "nearest" });
    }
  };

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

  const setQuickNavVisible = (visible: boolean) => {
    if (quickNavEl) {
      quickNavEl.hidden = !visible;
    }
  };

  const resetToIdle = () => {
    clearDebounce();
    searchSequence += 1;
    activeIndex = -1;
    resultsEl.replaceChildren();
    statusEl.textContent = IDLE_STATUS;
    setQuickNavVisible(true);
    syncClearButton();
  };

  const closeModal = (restoreFocus = true) => {
    clearDebounce();
    skipFocusRestore = !restoreFocus;
    if (dialog.open) {
      dialog.close();
    }
  };

  const quickLinks = dialog.querySelectorAll<HTMLAnchorElement>(
    "[data-search-quick-link]",
  );
  for (const link of quickLinks) {
    link.addEventListener("click", () => closeModal(false), { signal });
  }

  const runSearch = async (rawQuery: string) => {
    const query = rawQuery.trim();
    if (!query) {
      resetToIdle();
      return;
    }

    const seq = ++searchSequence;
    setQuickNavVisible(false);
    statusEl.textContent = LOADING_STATUS;

    const pagefind = await loadPagefind();
    if (signal.aborted || seq !== searchSequence || !dialog.open) {
      return;
    }

    if (!pagefind) {
      resultsEl.replaceChildren();
      activeIndex = -1;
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
        activeIndex = -1;
        statusEl.textContent = `未找到与「${query}」相关的内容`;
        return;
      }

      const totalCount = response.results.length;
      statusEl.textContent =
        totalCount > items.length
          ? `找到 ${totalCount} 条结果，显示前 ${items.length} 条`
          : `找到 ${totalCount} 条相关结果`;

      const fragment = document.createDocumentFragment();
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (!item) continue;
        fragment.appendChild(
          createResultItemElement(
            item,
            i,
            () => closeModal(false),
            (hoveredIndex) => setActiveIndex(hoveredIndex, false),
            signal,
          ),
        );
      }
      resultsEl.appendChild(fragment);
      setActiveIndex(0, false);
    } catch {
      if (signal.aborted || seq !== searchSequence || !dialog.open) {
        return;
      }
      resultsEl.replaceChildren();
      activeIndex = -1;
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
    setQuickNavVisible(false);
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
      resetToIdle();
    }
  };

  const triggerButtons = document.querySelectorAll<HTMLButtonElement>(
    "[data-search-trigger], [data-search-open]",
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
      if (dialog.open) {
        return;
      }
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

      if (
        event.key === "Enter" &&
        !isComposing &&
        !event.isComposing &&
        document.activeElement === input
      ) {
        const links = getResultLinks();
        const targetLink = links[Math.max(activeIndex, 0)];
        if (targetLink) {
          event.preventDefault();
          targetLink.click();
        }
        return;
      }

      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
        return;
      }

      const links = getResultLinks();
      if (links.length === 0) {
        return;
      }

      event.preventDefault();
      if (event.key === "ArrowDown") {
        const nextIndex = activeIndex < 0 ? 0 : activeIndex + 1;
        setActiveIndex(nextIndex, true);
      } else {
        const nextIndex = activeIndex <= 0 ? links.length - 1 : activeIndex - 1;
        setActiveIndex(nextIndex, true);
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
        return;
      }

      if (
        !dialog.open &&
        !event.repeat &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        event.key === "/" &&
        !isEditableElement(event.target)
      ) {
        const anyOpenDialog = document.querySelector("dialog[open]");
        if (anyOpenDialog) {
          return;
        }
        event.preventDefault();
        openModal();
      }
    },
    { signal },
  );

  signal.addEventListener("abort", () => {
    searchSequence += 1;
    closeModal(false);
  });
}
