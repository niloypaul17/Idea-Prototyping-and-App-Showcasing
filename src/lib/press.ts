/** A main button is felt as well as seen: a tiny buzz on phones that can (iPhone browsers cannot). */
export function feelPresses() {
  document.addEventListener('click', (e) => {
    if (e.isTrusted && (e.target as Element).closest?.('.btn-primary, [data-main]')) navigator.vibrate?.(8)
  })
  // Safari on iPhone shows :active only when somebody listens for touches
  document.addEventListener('touchstart', () => {}, { passive: true })
}
