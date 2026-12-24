// "Create": one button that opens the things you can make (ACTIONS in navItems.ts). In the left bar on computers and in the
// side bar on phones. Only movement and see-through change while it opens, so it stays smooth on slow phones.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { ACTIONS } from './navItems'
import { t } from '../lib/i18n'
import './create.css'

export function CreateMenu() {
  const [at, setAt] = useState<DOMRect | null>(null) // where the button is, while the menu is open
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!at) return
    list.current?.querySelector('a')?.focus({ preventScroll: true })
    const close = () => setAt(null)
    const away = (e: PointerEvent) => !button.current?.contains(e.target as Node) && !list.current?.contains(e.target as Node) && close()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation() // only this menu, not the side bar under it
        close()
        button.current?.focus()
      }
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
      if (!step) return
      e.preventDefault()
      const all = [...(list.current?.querySelectorAll('a') ?? [])]
      all[(all.indexOf(document.activeElement as HTMLAnchorElement) + step + all.length) % all.length]?.focus()
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', key)
      window.removeEventListener('resize', close)
    }
  }, [at])

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={Boolean(at)}
        onClick={(e) => setAt(at ? null : e.currentTarget.getBoundingClientRect())}
        className="create-button btn-glass h-12 w-full gap-2 text-[15px] font-semibold"
      >
        <Plus size={18} aria-hidden /> {t('Create')}
      </button>
      {at &&
        // on the page itself: the bars it stands in scroll and would cut it off
        createPortal(
          <div
            ref={list}
            role="group"
            aria-label={t('Create')}
            className="create-list glass-strong"
            style={{ top: at.bottom + 6, left: at.left, minWidth: at.width, maxHeight: innerHeight - at.bottom - 18 }}
          >
            {ACTIONS.map(({ to, label, icon: Icon, sec }) => (
              <Link key={to} to={to} onClick={() => setAt(null)}>
                <span className={`nav-icon ${sec ?? ''}`}>
                  <Icon size={17} strokeWidth={1.9} aria-hidden />
                </span>
                {t(label)}
              </Link>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
