const ACTIVATION_OFFSET_PX = 80;
let controller: AbortController | null = null;

export function cleanupTocScrollSpy(): void {
  controller?.abort();
  controller = null;
}

export function initTocScrollSpy(): void {
  cleanupTocScrollSpy();
  // This also works for a single heading without a table of contents.
  const target = document.querySelector<HTMLElement>(".prose h2:target");
  if (target) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  }

  const desktop = document.querySelector<HTMLElement>("[data-toc-desktop]");
  const mobile =
    document.querySelector<HTMLDetailsElement>("[data-toc-mobile]");
  if (!desktop || !mobile) return;

  controller = new AbortController();
  const { signal } = controller;
  const links = document.querySelectorAll<HTMLAnchorElement>("[data-toc-link]");
  const headings = Array.from(
    document.querySelectorAll<HTMLElement>(".prose h2[id]"),
  );
  if (headings.length === 0) return;

  let active: HTMLElement | undefined;
  let width = window.innerWidth;
  let reading = false;
  let frame = 0;

  function update() {
    frame = 0;
    const resized = width !== window.innerWidth;
    width = window.innerWidth;
    const atEnd =
      window.scrollY > 0 &&
      window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 1;
    const passed = headings.findLast(
      (heading) => heading.getBoundingClientRect().top <= ACTIVATION_OFFSET_PX,
    );
    let current = atEnd ? headings.at(-1) : (passed ?? headings[0]);

    if (resized && reading && active && active !== current) {
      // Reflow can move the reader across sections when the columns change.
      active.scrollIntoView({ block: "start" });
      current = active;
    }
    reading = Boolean(passed);
    if (!current || (!resized && current === active)) return;
    active = current;

    for (const link of links) {
      if (link.dataset.tocLink !== current.id) {
        link.removeAttribute("aria-current");
        continue;
      }
      link.setAttribute("aria-current", "location");
      // Scroll only the sidebar. scrollIntoView() can move the article too.
      if (desktop?.clientHeight && desktop.contains(link)) {
        const bottom = link.offsetTop + link.offsetHeight;
        if (link.offsetTop < desktop.scrollTop) {
          desktop.scrollTop = link.offsetTop;
        } else if (bottom > desktop.scrollTop + desktop.clientHeight) {
          desktop.scrollTop = bottom - desktop.clientHeight;
        }
      }
    }
  }

  function scheduleUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  for (const link of links) {
    link.addEventListener(
      "click",
      (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
          return;
        }
        const heading = document.getElementById(link.dataset.tocLink ?? "");
        if (!heading) return;
        // Let normal fragment navigation handle the URL and scroll-margin.
        mobile.open = false;
        heading.focus({ preventScroll: true });
        scheduleUpdate();
      },
      { signal },
    );
  }

  update();
  window.addEventListener("scroll", scheduleUpdate, { passive: true, signal });
  window.addEventListener("resize", scheduleUpdate, { signal });
  signal.addEventListener("abort", () => cancelAnimationFrame(frame));
}
