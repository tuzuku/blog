let activeController: AbortController | null = null;

function parseTags(raw: string | undefined): string[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function readPageSize(container: HTMLElement): number {
  const parsed = Number.parseInt(container.dataset.pageSize ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 15;
}

function syncTagUrlParam(tag: string): void {
  try {
    const url = new URL(window.location.href);
    if (tag === "all") {
      url.searchParams.delete("tag");
    } else {
      url.searchParams.set("tag", tag);
    }
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  } catch {
    // Ignore history errors in restricted contexts
  }
}

export function cleanupMemosTimeline(): void {
  activeController?.abort();
  activeController = null;
}

export function initMemosTimeline(): void {
  cleanupMemosTimeline();
  activeController = new AbortController();
  const { signal } = activeController;

  const container = document.querySelector<HTMLElement>(
    "[data-memos-timeline]",
  );
  if (!container) {
    return;
  }

  const pageSize = readPageSize(container);
  const items = Array.from(
    container.querySelectorAll<HTMLElement>("[data-memo-item]"),
  );
  const filterButtons = Array.from(
    container.querySelectorAll<HTMLButtonElement>("[data-memo-filter]"),
  );
  const tagTriggers = Array.from(
    container.querySelectorAll<HTMLButtonElement>("[data-memo-tag-trigger]"),
  );
  const loadMoreButton = container.querySelector<HTMLButtonElement>(
    "[data-memos-load-more]",
  );
  const statusEl = container.querySelector<HTMLElement>("[data-memos-status]");
  const summaryEl = container.querySelector<HTMLElement>(
    "[data-memos-summary]",
  );
  const emptyEl = container.querySelector<HTMLElement>("[data-memos-empty]");

  const availableTags = new Set(
    filterButtons
      .map((btn) => btn.dataset.memoFilter)
      .filter((tag): tag is string => Boolean(tag && tag !== "all")),
  );

  const initialQueryTag = new URLSearchParams(window.location.search).get(
    "tag",
  );
  let activeTag =
    initialQueryTag && availableTags.has(initialQueryTag)
      ? initialQueryTag
      : "all";
  let visibleLimit = pageSize;

  const itemTags = new Map<HTMLElement, string[]>(
    items.map((item) => [item, parseTags(item.dataset.tags)]),
  );

  const render = () => {
    const matching = items.filter((item) => {
      if (activeTag === "all") {
        return true;
      }
      return itemTags.get(item)?.includes(activeTag) ?? false;
    });

    const visibleSet = new Set(matching.slice(0, visibleLimit));
    for (const item of items) {
      item.hidden = !visibleSet.has(item);
    }

    for (const button of filterButtons) {
      const value = button.dataset.memoFilter ?? "all";
      button.setAttribute("aria-pressed", String(value === activeTag));
    }

    const visibleCount = visibleSet.size;
    const totalMatching = matching.length;
    const remaining = Math.max(0, totalMatching - visibleCount);

    if (emptyEl) {
      emptyEl.hidden = totalMatching > 0;
    }

    if (loadMoreButton) {
      if (remaining > 0) {
        loadMoreButton.hidden = false;
        loadMoreButton.textContent = `加载更多（剩余 ${remaining} 条）`;
      } else {
        loadMoreButton.hidden = true;
      }
    }

    const labelText =
      activeTag === "all"
        ? `共 ${totalMatching} 条动态，当前显示 ${visibleCount} 条`
        : `标签「${activeTag}」：共 ${totalMatching} 条动态，当前显示 ${visibleCount} 条`;

    if (statusEl) {
      statusEl.textContent = labelText;
    }

    if (summaryEl) {
      summaryEl.textContent =
        totalMatching === 0
          ? ""
          : remaining > 0
            ? `已展示 ${visibleCount} / ${totalMatching} 条`
            : `已展示全部 ${totalMatching} 条动态`;
    }
  };

  const selectTag = (nextTag: string) => {
    const normalized =
      nextTag === "all" || availableTags.has(nextTag) ? nextTag : "all";
    activeTag = normalized;
    visibleLimit = pageSize;
    syncTagUrlParam(activeTag);
    render();
  };

  for (const button of filterButtons) {
    button.addEventListener(
      "click",
      () => {
        selectTag(button.dataset.memoFilter ?? "all");
      },
      { signal },
    );
  }

  for (const trigger of tagTriggers) {
    trigger.addEventListener(
      "click",
      () => {
        const tag = trigger.dataset.memoTagTrigger;
        if (tag) {
          selectTag(tag);
        }
      },
      { signal },
    );
  }

  loadMoreButton?.addEventListener(
    "click",
    () => {
      visibleLimit += pageSize;
      render();
    },
    { signal },
  );

  render();
}
