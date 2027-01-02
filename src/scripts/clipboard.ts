export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Missing Clipboard API and denied permission both require manual copying.
    return false;
  }
}
