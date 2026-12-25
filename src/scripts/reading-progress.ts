let activeScrollController: AbortController | null = null;

const HEADER_SCROLL_THRESHOLD_PX = 16;
const BACK_TO_TOP_THRESHOLD_PX = 340;

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function cleanupScrollFeatures(): void {
  activeScrollController?.abort();
  activeScrollController = null;
}

export function initScrollFeatures(): void {
  cleanupScrollFeatures();
  activeScrollController = new AbortController();
  const { signal } = activeScrollController;

  const header = document.querySelector<HTMLElement>("[data-site-header]");
  const progressBar = document.querySelector<HTMLElement>(
    "[data-reading-progress]",
  );
  const tocProgress = document.querySelector<HTMLElement>(
    "[data-toc-progress]",
  );
  const tocProgressBar = document.querySelector<HTMLElement>(
    "[data-toc-progress-bar]",
  );
  const articleBody = document.querySelector<HTMLElement>(
    "[data-article-body]",
  );
  const floatingControls = document.querySelector<HTMLElement>(
    "[data-floating-controls]",
  );
  const main = document.getElementById("main-content");
  const backToTop =
    document.querySelector<HTMLButtonElement>("[data-back-to-top]");
  const mobileTocJump = document.querySelector<HTMLButtonElement>(
    "[data-mobile-toc-jump]",
  );

  const update = () => {
    const scrollY = window.scrollY;
    const showFloating = scrollY > BACK_TO_TOP_THRESHOLD_PX;

    if (header) {
      header.dataset.scrolled =
        scrollY > HEADER_SCROLL_THRESHOLD_PX ? "true" : "false";
    }

    if (floatingControls) {
      floatingControls.dataset.visible = showFloating ? "true" : "false";
      floatingControls.inert = !showFloating;
    }

    if (backToTop) {
      backToTop.dataset.visible = showFloating ? "true" : "false";
    }

    if (progressBar || tocProgress || tocProgressBar) {
      let ratio = 0;
      if (articleBody) {
        const rect = articleBody.getBoundingClientRect();
        const articleTop = rect.top + scrollY;
        const scrollableHeight = Math.max(
          1,
          articleBody.offsetHeight - window.innerHeight * 0.72,
        );
        ratio = Math.min(
          1,
          Math.max(0, (scrollY - articleTop + 80) / scrollableHeight),
        );
      } else {
        const maxScroll = Math.max(
          1,
          document.documentElement.scrollHeight - window.innerHeight,
        );
        ratio = Math.min(1, Math.max(0, scrollY / maxScroll));
      }

      const scaleStr = `scaleX(${ratio.toFixed(4)})`;

      if (progressBar) {
        progressBar.style.transform = scaleStr;
        progressBar.dataset.active = scrollY > 24 ? "true" : "false";
      }

      if (tocProgressBar) {
        tocProgressBar.style.transform = scaleStr;
      }

      if (tocProgress) {
        tocProgress.textContent = `${Math.round(ratio * 100)}%`;
      }
    }
  };

  let rafId: number | null = null;
  const scheduleUpdate = () => {
    if (rafId !== null || signal.aborted) {
      return;
    }
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      if (!signal.aborted) {
        update();
      }
    });
  };

  signal.addEventListener("abort", () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  window.addEventListener("scroll", scheduleUpdate, { passive: true, signal });
  window.addEventListener("resize", scheduleUpdate, { passive: true, signal });

  backToTop?.addEventListener(
    "click",
    () => {
      main?.focus({ preventScroll: true });
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    },
    { signal },
  );

  mobileTocJump?.addEventListener(
    "click",
    () => {
      const mobileToc = document.querySelector<HTMLDetailsElement>(
        "details[data-toc-mobile]",
      );
      if (!mobileToc) {
        return;
      }
      mobileToc.open = true;
      mobileToc.querySelector("summary")?.focus({ preventScroll: true });
      const top = Math.max(
        0,
        mobileToc.getBoundingClientRect().top + window.scrollY - 88,
      );
      window.scrollTo({
        top,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    },
    { signal },
  );

  update();
}
