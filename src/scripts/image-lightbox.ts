let activeLightboxController: AbortController | null = null;

const LIGHTBOX_DIALOG_ID = "image-lightbox-dialog";

interface LightboxElements {
  dialog: HTMLDialogElement;
  image: HTMLImageElement;
  caption: HTMLParagraphElement;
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
    const closeButton = existing.querySelector<HTMLButtonElement>(
      "[data-lightbox-close]",
    );
    if (image && caption && closeButton) {
      return { dialog: existing, image, caption, closeButton };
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

  const caption = document.createElement("p");
  caption.className = "lightbox-caption";
  caption.dataset.lightboxCaption = "";

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "lightbox-close";
  closeButton.dataset.lightboxClose = "";
  closeButton.setAttribute("aria-label", "关闭图片预览");
  closeButton.textContent = "关闭";

  const image = document.createElement("img");
  image.className = "lightbox-image";
  image.dataset.lightboxImage = "";
  image.alt = "";

  toolbar.append(caption, closeButton);
  shell.append(toolbar, image);
  dialog.append(shell);
  document.body.append(dialog);

  return { dialog, image, caption, closeButton };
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
    document.querySelectorAll<HTMLImageElement>(".prose img"),
  ).filter((img) => !img.closest("a"));

  if (images.length === 0) {
    const existing = document.getElementById(LIGHTBOX_DIALOG_ID);
    if (existing instanceof HTMLDialogElement && existing.open) {
      existing.close();
    }
    return;
  }

  const { dialog, image, caption, closeButton } = getOrCreateLightbox();

  const openLightbox = (sourceImg: HTMLImageElement) => {
    const src = sourceImg.currentSrc || sourceImg.src;
    if (!src) {
      return;
    }
    const alt = sourceImg.alt.trim();
    image.src = src;
    image.alt = alt;
    caption.textContent = alt;
    caption.hidden = alt.length === 0;

    if (!dialog.open) {
      dialog.showModal();
    }
  };

  for (const img of images) {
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
        openLightbox(img);
      },
      { signal },
    );

    img.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openLightbox(img);
        }
      },
      { signal },
    );
  }

  closeButton.addEventListener(
    "click",
    () => {
      if (dialog.open) {
        dialog.close();
      }
    },
    { signal },
  );

  dialog.addEventListener(
    "click",
    (event) => {
      if (event.target === dialog && dialog.open) {
        dialog.close();
      }
    },
    { signal },
  );

  signal.addEventListener("abort", () => {
    if (dialog.open) {
      dialog.close();
    }
  });
}
