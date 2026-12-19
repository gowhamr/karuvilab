/**
 * Browser-safe clipboard helper with fallback for restricted/unfocused contexts.
 * Tries navigator.clipboard.writeText() first, then falls back to a hidden textarea
 * with document.execCommand('copy'). Returns false if both methods are blocked.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Clipboard API may reject in unfocused or restricted contexts; try execCommand fallback.
    }
  }

  if (typeof document !== 'undefined' && document.body) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.setAttribute('aria-hidden', 'true');
    textarea.tabIndex = -1;
    textarea.className = 'fixed top-0 left-0 w-px h-px opacity-0 pointer-events-none';
    document.body.appendChild(textarea);

    try {
      textarea.focus({ preventScroll: true });
      textarea.select();
      if (typeof textarea.setSelectionRange === 'function') {
        textarea.setSelectionRange(0, text.length);
      }
      if (typeof document.execCommand === 'function') {
        return document.execCommand('copy');
      }
      return false;
    } catch {
      return false;
    } finally {
      if (textarea.parentNode) {
        textarea.parentNode.removeChild(textarea);
      }
    }
  }

  return false;
}
