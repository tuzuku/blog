import { cleanupCodeCopy, initCodeCopy } from "./code-copy";
import { cleanupGiscus, initGiscus } from "./giscus";
import { cleanupImageLightbox, initImageLightbox } from "./image-lightbox";
import { cleanupMemosTimeline, initMemosTimeline } from "./memos-timeline";
import { cleanupMermaidDiagrams, initMermaidDiagrams } from "./mermaid";
import { cleanupSearchModal, initSearchModal } from "./search-modal";
import { cleanupShellControls, initShellControls } from "./shell-controls";
import { cleanupTocScrollSpy, initTocScrollSpy } from "./toc-scrollspy";

let lifecycleBound = false;

export function cleanupClientFeatures(): void {
  cleanupGiscus();
  cleanupSearchModal();
  cleanupImageLightbox();
  cleanupMermaidDiagrams();
  cleanupCodeCopy();
  cleanupTocScrollSpy();
  cleanupMemosTimeline();
  cleanupShellControls();
}

export function initClientFeatures(): void {
  initShellControls();
  initSearchModal();
  initTocScrollSpy();
  initMemosTimeline();
  initCodeCopy();
  initImageLightbox();
  initMermaidDiagrams();
  initGiscus();
}

export function bindClientLifecycle(): void {
  if (lifecycleBound) {
    return;
  }
  lifecycleBound = true;

  document.addEventListener("astro:before-swap", cleanupClientFeatures);
  document.addEventListener("astro:page-load", initClientFeatures);

  // Defensive fallback only if the module was evaluated after window load already settled
  if (document.readyState === "complete") {
    initClientFeatures();
  }
}
