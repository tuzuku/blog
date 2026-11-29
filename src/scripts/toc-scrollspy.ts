let activeTocController: AbortController | null = null;

const ACTIVATION_OFFSET_PX = 130;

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

  let currentActiveSlug: string | null = null;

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

  // Collapse mobile TOC drawer after selecting a heading link
  const mobileDetails = document.querySelector<HTMLDetailsElement>(
    "details[data-toc-mobile]",
  );
  if (mobileDetails) {
    mobileDetails.addEventListener(
      "click",
      (event) => {
        const target = event.target;
        if (
          target instanceof HTMLElement &&
          target.closest("a[data-toc-link]")
        ) {
          mobileDetails.open = false;
        }
      },
      { signal },
    );
  }
}
