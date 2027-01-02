import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { Check, ChevronDown, Plus } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { t } from '../lib/i18n'

// Small chip showing the community in view, or All of them. Tap it to switch to another community you belong to,
// or to join / start one. (A "community" is a circle in the database; only the word changed.)
// stronger blur than a bar, so the page text behind the list never shows through it
const POP_BLUR = {
  backdropFilter: 'blur(22px) saturate(170%)',
  WebkitBackdropFilter: 'blur(22px) saturate(170%)',
}

export function CommunitySwitcher({ className = '' }: { className?: string }) {
  const { chosen, circles, setCircleId } = useSession()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  // the list is drawn on the page itself (a portal): inside the top bar's own glass it could not blur the page behind
  const at = box.current?.getBoundingClientRect()

  // close on outside tap or Escape
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) =>
      !box.current?.contains(e.target as Node) &&
      !list.current?.contains(e.target as Node) &&
      setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <div ref={box} className={`relative min-w-0 ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-9 max-w-full items-center gap-1 rounded-xl px-2 text-left text-sm font-semibold text-ink-950 max-md:pr-0 hover:bg-surface/60"
      >
        <span className="line-clamp-2 leading-5 wrap-anywhere">{chosen?.name ?? (circles.length ? t('All communities') : t('Community'))}</span>
        <ChevronDown
          size={15}
          strokeWidth={2}
          className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open &&
        createPortal(
          <ul
            ref={list}
            aria-label={t('Your communities')}
            style={{
              ...POP_BLUR,
              top: (at?.bottom ?? 60) + 4,
              left: Math.max(8, Math.min(at?.left ?? 8, window.innerWidth - 264)),
            }}
            className="glass-strong fixed z-[1400] w-64 max-w-[80vw] rounded-2xl p-2"
          >
            {(circles.length ? [{ id: 'all', name: t('All communities') }, ...circles] : []).map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  aria-current={c.id === (chosen?.id ?? 'all')}
                  onClick={() => {
                    setCircleId(c.id)
                    setOpen(false)
                  }}
                  className="flex h-10 w-full items-center gap-2 rounded-xl px-2 text-left text-sm text-ink-900 hover:bg-ink-100/70"
                >
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  {c.id === (chosen?.id ?? 'all') && (
                    <Check size={16} className="shrink-0 text-accent-strong" />
                  )}
                </button>
              </li>
            ))}
            <li>
              <Link
                to="/join"
                onClick={() => setOpen(false)}
                className="flex h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-accent-strong hover:bg-ink-100/70"
              >
                <Plus size={16} /> {t('Join or start a community')}
              </Link>
            </li>
          </ul>,
          document.body,
        )}
    </div>
  )
}
