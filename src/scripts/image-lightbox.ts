let activeLightboxController: AbortController | null = null;

const LIGHTBOX_DIALOG_ID = "image-lightbox-dialog";

interface LightboxElements {
  dialog: HTMLDialogElement;
  image: HTMLImageElement;
  caption: HTMLParagraphElement;
  counter: HTMLSpanElement;
  prevButton: HTMLButtonElement;
  nextButton: HTMLButtonElement;
  closeButton: HTMLButtonElement;
}

function getOrCreateLightbox(): LightboxElements {
  const existing = document.getElementById(LIGHTBOX_DIALOG_ID);
  if (existing instanceof HTMLDialogElement) {
    const image = existing.querySelector<HTMLImageElement>(
      "[data-lightbox-image]",
    );
    const caption = existing.querySelector<HTMLParagraphElement>(
      "[data-lightbox-caption]",
    );
    const counter = existing.querySelector<HTMLSpanElement>(
      "[data-lightbox-counter]",
    );
    const prevButton = existing.querySelector<HTMLButtonElement>(
      "[data-lightbox-prev]",
    );
    const nextButton = existing.querySelector<HTMLButtonElement>(
      "[data-lightbox-next]",
    );
    const closeButton = existing.querySelector<HTMLButtonElement>(
      "[data-lightbox-close]",
    );
    if (
      image &&
      caption &&
      counter &&
      prevButton &&
      nextButton &&
      closeButton
    ) {
      return {
        dialog: existing,
        image,
        caption,
        counter,
        prevButton,
        nextButton,
        closeButton,
      };
    }
    existing.remove();
  }

  const dialog = document.createElement("dialog");
  dialog.id = LIGHTBOX_DIALOG_ID;
  dialog.dataset.imageLightbox = "";
  dialog.dataset.pagefindIgnore = "";
  dialog.setAttribute("aria-label", "图片灯箱预览");

  const shell = document.createElement("div");
  shell.className = "lightbox-shell";

  const toolbar = document.createElement("div");
  toolbar.className = "lightbox-toolbar";

  const meta = document.createElement("div");
  meta.className = "lightbox-meta";

  const counter = document.createElement("span");
  counter.className = "lightbox-counter";
  counter.dataset.lightboxCounter = "";
  counter.hidden = true;

  const caption = document.createElement("p");
  caption.className = "lightbox-caption";
  caption.dataset.lightboxCaption = "";

  meta.append(counter, caption);

  const actions = document.createElement("div");
  actions.className = "lightbox-actions";

  const prevButton = document.createElement("button");
  prevButton.type = "button";
  prevButton.className = "lightbox-nav";
  prevButton.dataset.lightboxPrev = "";
  prevButton.setAttribute("aria-label", "上一张图片");
  prevButton.textContent = "←";
  prevButton.hidden = true;

  const nextButton = document.createElement("button");
  nextButton.type = "button";
  nextButton.className = "lightbox-nav";
  nextButton.dataset.lightboxNext = "";
  nextButton.setAttribute("aria-label", "下一张图片");
  nextButton.textContent = "→";
  nextButton.hidden = true;

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "lightbox-close";
  closeButton.dataset.lightboxClose = "";
  closeButton.setAttribute("aria-label", "关闭图片预览");
  closeButton.textContent = "关闭";

  actions.append(prevButton, nextButton, closeButton);

  const stage = document.createElement("div");
  stage.className = "lightbox-stage";

  const image = document.createElement("img");
  image.className = "lightbox-image";
  image.dataset.lightboxImage = "";
  image.alt = "";

  stage.append(image);
  toolbar.append(meta, actions);
  shell.append(toolbar, stage);
  dialog.append(shell);
  document.body.append(dialog);

  return {
    dialog,
    image,
    caption,
    counter,
    prevButton,
    nextButton,
    closeButton,
  };
}

export function cleanupImageLightbox(): void {
  activeLightboxController?.abort();
  activeLightboxController = null;
}

export function initImageLightbox(): void {
  cleanupImageLightbox();
  activeLightboxController = new AbortController();
  const { signal } = activeLightboxController;

  const images = Array.from(
    document.querySelectorAll<HTMLImageElement>(
      "[data-article-cover] img, .prose img",
    ),
  ).filter((img) => !img.closest("a"));

  if (images.length === 0) {
    const existing = document.getElementById(LIGHTBOX_DIALOG_ID);
    if (existing instanceof HTMLDialogElement && existing.open) {
      existing.close();
    }
    return;
  }

  const {
    dialog,
    image,
    caption,
    counter,
    prevButton,
    nextButton,
    closeButton,
  } = getOrCreateLightbox();

  let currentIndex = -1;
  let lastTrigger: HTMLElement | null = null;
  let skipFocusRestore = false;

  const renderAtIndex = (index: number) => {
    const normalized =
      ((index % images.length) + images.length) % images.length;
    const sourceImg = images[normalized];
    if (!sourceImg) {
      return false;
    }
    const src = sourceImg.currentSrc || sourceImg.src;
    if (!src) {
      return false;
    }

    currentIndex = normalized;
    const alt = sourceImg.alt.trim();
    image.src = src;
    image.alt = alt;
    caption.textContent = alt;
    caption.hidden = alt.length === 0;

    const hasMultiple = images.length > 1;
    counter.hidden = !hasMultiple;
    prevButton.hidden = !hasMultiple;
    nextButton.hidden = !hasMultiple;
    if (hasMultiple) {
      counter.textContent = `${currentIndex + 1} / ${images.length}`;
    }
    return true;
  };

  const openLightbox = (index: number, trigger: HTMLElement) => {
    if (!renderAtIndex(index)) {
      return;
    }
    lastTrigger = trigger;
    skipFocusRestore = false;
    if (!dialog.open) {
      dialog.showModal();
    }
  };

  const closeLightbox = (restoreFocus = true) => {
    skipFocusRestore = !restoreFocus;
    if (dialog.open) {
      dialog.close();
    }
  };

  for (let i = 0; i < images.length; i += 1) {
    const img = images[i];
    if (!img) continue;

    img.dataset.lightboxTrigger = "true";
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    img.setAttribute(
      "aria-label",
      img.alt.trim() ? `放大查看图片：${img.alt.trim()}` : "放大查看图片",
    );

    img.addEventListener(
      "click",
      () => {
        openLightbox(i, img);
      },
      { signal },
    );

    img.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openLightbox(i, img);
        }
      },
      { signal },
    );
  }

  prevButton.addEventListener(
    "click",
    () => {
      if (images.length > 1) {
        renderAtIndex(currentIndex - 1);
      }
    },
    { signal },
  );

  nextButton.addEventListener(
    "click",
    () => {
      if (images.length > 1) {
        renderAtIndex(currentIndex + 1);
      }
    },
    { signal },
  );

  closeButton.addEventListener(
    "click",
    () => {
      closeLightbox(true);
    },
    { signal },
  );

  dialog.addEventListener(
    "click",
    (event) => {
      if (event.target === dialog && dialog.open) {
        closeLightbox(true);
      }
    },
    { signal },
  );

  dialog.addEventListener(
    "keydown",
    (event) => {
      if (images.length <= 1) {
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        renderAtIndex(currentIndex - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        renderAtIndex(currentIndex + 1);
      }
    },
    { signal },
  );

  dialog.addEventListener(
    "close",
    () => {
      image.removeAttribute("src");
      image.alt = "";
      if (!skipFocusRestore && lastTrigger?.isConnected) {
        lastTrigger.focus();
      }
      skipFocusRestore = false;
      lastTrigger = null;
    },
    { signal },
  );

  signal.addEventListener("abort", () => {
    closeLightbox(false);
  });
}
