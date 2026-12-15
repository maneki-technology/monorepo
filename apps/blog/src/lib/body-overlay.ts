/**
 * Moves a full-screen overlay rendered inside the page content to <body>, and removes it
 * once the router replaces that content.
 */
export function moveOverlayToBody(overlay: HTMLElement, content: HTMLElement): void {
  const marker = document.createComment(overlay.localName);
  overlay.parentNode?.insertBefore(marker, overlay);
  document.body.appendChild(overlay);

  const observer = new MutationObserver(() => {
    if (marker.isConnected) return;
    observer.disconnect();
    overlay.remove();
  });
  observer.observe(content, { childList: true, subtree: true });
}
