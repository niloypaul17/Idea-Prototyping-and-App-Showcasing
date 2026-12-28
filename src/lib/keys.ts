// Using the app without a mouse, for every screen at once: arrows move in rows of tabs, choices and menus; in an open window
// Tab goes round inside it, and when it closes the focus is back where it was.
const GROUP = '[role=tablist], [role=radiogroup], [role=menu]'
const ITEM = '[role=tab], [role=radio], [role^=menuitem], a[href], button'
const CAN = 'a[href], button:not(:disabled), input:not(:disabled):not([type=hidden]), select:not(:disabled), textarea:not(:disabled), [tabindex="0"], video[controls], summary'
const seen = (e: Element) => e.checkVisibility({ visibilityProperty: true })
const open = () => [...document.querySelectorAll<HTMLElement>('[role=dialog][aria-modal=true]')].filter(seen).pop()

export function startKeys() {
  let before: HTMLElement | null = null // where the focus was outside of windows
  document.addEventListener('focusin', (e) => {
    const el = e.target as HTMLElement
    if (!el.closest('[role=dialog]')) before = el
  })
  // after something may have opened or closed (closing plays for 170 ms)
  const settle = () => {
    const box = open(), at = document.activeElement
    if (box && !box.contains(at)) {
      if (!box.hasAttribute('tabindex')) box.tabIndex = -1
      box.focus({ preventScroll: true })
    } else if (!box && (at === document.body || !at) && before?.isConnected) before.focus({ preventScroll: true })
  }
  document.addEventListener('click', () => setTimeout(settle, 300))

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setTimeout(settle, 300)
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
    const at = e.target as HTMLElement
    if (e.key === 'Tab') {
      const box = open()
      if (!box) return
      const all = [...box.querySelectorAll<HTMLElement>(CAN)].filter(seen)
      const to = !box.contains(at) ? all[0] : e.shiftKey && (at === all[0] || at === box) ? all.at(-1) : !e.shiftKey && at === all.at(-1) ? all[0] : null
      if (to) (e.preventDefault(), to.focus())
      return
    }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: -Infinity, End: Infinity }[e.key]
    const group = step && at.matches(ITEM) && at.closest(GROUP)
    if (!group) return
    const all = [...group.querySelectorAll<HTMLElement>(ITEM)].filter((x) => seen(x) && !(x as HTMLButtonElement).disabled), i = all.indexOf(at)
    const to = all[step === -Infinity ? 0 : step === Infinity ? all.length - 1 : (i + step + all.length) % all.length]
    if (!to || to === at) return
    e.preventDefault()
    to.focus()
    if (to.matches('[role=tab]:not(a), [role=radio]')) to.click() // as with the browser's own radio buttons
  })
}
