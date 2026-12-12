import { copyTextToClipboard } from "./clipboard";

let activeTocController: AbortController | null = null;

const ACTIVATION_OFFSET_PX = 160;
const ANCHOR_COPIED_RESET_MS = 1800;

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function attachHeadingAnchors(
  headings: readonly { slug: string; element: HTMLElement }[],
  signal: AbortSignal,
): void {
  const timers = new Map<HTMLButtonElement, number>();

  signal.addEventListener("abort", () => {
    for (const timerId of timers.values()) {
      window.clearTimeout(timerId);
    }
    timers.clear();
  });

  for (const { slug, element } of headings) {
    if (element.querySelector("[data-heading-anchor]")) {
      continue;
    }

    const button = document.createElement("button");
    button.type = "button";
    button.className = "heading-anchor-btn";
    button.dataset.headingAnchor = slug;
    button.dataset.pagefindIgnore = "";
    button.setAttribute(
      "aria-label",
      `复制章节链接：${element.textContent?.trim() ?? slug}`,
    );
    button.setAttribute("title", "复制本节链接");
    button.textContent = "#";

    button.addEventListener(
      "click",
      async (event) => {
        event.preventDefault();
        const url = new URL(window.location.href);
        url.hash = slug;
        try {
          window.history.replaceState(
            window.history.state,
            "",
            `${url.pathname}${url.search}${url.hash}`,
          );
        } catch {
          // Ignore history errors in restricted contexts
        }

        const copied = await copyTextToClipboard(url.href);
        if (!copied || signal.aborted) {
          return;
        }

        const existingTimer = timers.get(button);
        if (existingTimer !== undefined) {
          window.clearTimeout(existingTimer);
        }

        button.dataset.copied = "true";
        button.textContent = "✓";
        button.setAttribute("title", "已复制链接");

        const resetTimer = window.setTimeout(() => {
          if (signal.aborted) {
            return;
          }
          delete button.dataset.copied;
          button.textContent = "#";
          button.setAttribute("title", "复制本节链接");
          timers.delete(button);
        }, ANCHOR_COPIED_RESET_MS);

        timers.set(button, resetTimer);
      },
      { signal },
    );

    element.appendChild(button);
  }
}

export function cleanupTocScrollSpy(): void {
  activeTocController?.abort();
  activeTocController = null;
}

export function initTocScrollSpy(): void {
  cleanupTocScrollSpy();
  activeTocController = new AbortController();
  const { signal } = activeTocController;

  const tocLinks = Array.from(
    document.querySelectorAll<HTMLAnchorElement>("[data-toc-link]"),
  );
  if (tocLinks.length === 0) {
    return;
  }

  // Group links by target slug so desktop and mobile TOC stay in sync
  const linksBySlug = new Map<string, HTMLAnchorElement[]>();
  const orderedSlugs: string[] = [];

  for (const link of tocLinks) {
    const slug = link.dataset.tocLink;
    if (!slug) {
      continue;
    }
    const existing = linksBySlug.get(slug);
    if (existing) {
      existing.push(link);
    } else {
      linksBySlug.set(slug, [link]);
      orderedSlugs.push(slug);
    }
  }

  const headings: { slug: string; element: HTMLElement }[] = [];
  for (const slug of orderedSlugs) {
    const element = document.getElementById(slug);
    if (element) {
      headings.push({ slug, element });
    }
  }

  if (headings.length === 0) {
    return;
  }

  attachHeadingAnchors(headings, signal);

  const desktopTocScroll =
    document.querySelector<HTMLElement>("[data-toc-scroll]");
  let currentActiveSlug: string | null = null;

  const keepDesktopLinkVisible = (slug: string) => {
    if (!desktopTocScroll) {
      return;
    }
    const activeLink = desktopTocScroll.querySelector<HTMLElement>(
      `[data-toc-link="${CSS.escape(slug)}"]`,
    );
    if (!activeLink) {
      return;
    }
    const containerRect = desktopTocScroll.getBoundingClientRect();
    const linkRect = activeLink.getBoundingClientRect();
    const padding = 24;
    if (linkRect.top < containerRect.top + padding) {
      desktopTocScroll.scrollTop -= containerRect.top + padding - linkRect.top;
    } else if (linkRect.bottom > containerRect.bottom - padding) {
      desktopTocScroll.scrollTop +=
        linkRect.bottom - (containerRect.bottom - padding);
    }
  };

  const setActiveSlug = (nextSlug: string) => {
    if (currentActiveSlug === nextSlug) {
      return;
    }
    currentActiveSlug = nextSlug;
    for (const [slug, links] of linksBySlug) {
      const isActive = slug === nextSlug;
      for (const link of links) {
        if (isActive) {
          link.setAttribute("aria-current", "location");
          link.dataset.active = "true";
        } else {
          link.removeAttribute("aria-current");
          delete link.dataset.active;
        }
      }
    }
    keepDesktopLinkVisible(nextSlug);
  };

  const computeActiveHeading = (): string => {
    const isAtBottom =
      window.innerHeight + window.scrollY >=
      document.documentElement.scrollHeight - 4;

    if (isAtBottom && headings.length > 0) {
      const last = headings[headings.length - 1];
      if (last) {
        return last.slug;
      }
    }

    let activeSlug = headings[0]?.slug ?? "";
    for (const item of headings) {
      const top = item.element.getBoundingClientRect().top;
      if (top <= ACTIVATION_OFFSET_PX) {
        activeSlug = item.slug;
      } else {
        break;
      }
    }
    return activeSlug;
  };

  let rafId: number | null = null;
  const scheduleUpdate = () => {
    if (rafId !== null || signal.aborted) {
      return;
    }
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      if (signal.aborted) {
        return;
      }
      setActiveSlug(computeActiveHeading());
    });
  };

  signal.addEventListener("abort", () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  // Run immediately for initial viewport position
  setActiveSlug(computeActiveHeading());

  window.addEventListener("scroll", scheduleUpdate, {
    passive: true,
    signal,
  });
  window.addEventListener("resize", scheduleUpdate, {
    passive: true,
    signal,
  });
  window.addEventListener("hashchange", scheduleUpdate, { signal });

  const mobileDetails = document.querySelector<HTMLDetailsElement>(
    "details[data-toc-mobile]",
  );

  for (const link of tocLinks) {
    link.addEventListener(
      "click",
      (event) => {
        const slug = link.dataset.tocLink;
        const target = slug ? document.getElementById(slug) : null;
        if (!slug || !target) {
          return;
        }
        event.preventDefault();
        if (mobileDetails?.contains(link)) {
          mobileDetails.open = false;
        }
        const top = Math.max(
          0,
          target.getBoundingClientRect().top + window.scrollY - 88,
        );
        window.scrollTo({
          top,
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
        setActiveSlug(slug);
        try {
          window.history.replaceState(
            window.history.state,
            "",
            `${window.location.pathname}${window.location.search}#${encodeURIComponent(slug)}`,
          );
        } catch {
          // Ignore history errors
        }
      },
      { signal },
    );
  }
}
