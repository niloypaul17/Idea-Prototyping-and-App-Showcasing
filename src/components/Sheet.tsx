// A bottom sheet for the signed-in app (report, confirm an admin action). Same look and motion as the
// sign-in email sheet: slides up, closes with ✕, Escape, a tap outside or a swipe down on its top bar.
// Rendered on <body> (a portal), so a moving parent can't shift it. Over a whole-screen photo it lies in that window
// ([data-sheets]), because nothing outside of a modal window can be seen or used.
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import './sheet.css'
import { t } from '../lib/i18n'

const CLOSE_MS = 170 // matches app-sheet-out in sheet.css

export function Sheet({
  title,
  subtitle,
  onClose,
  dismiss = false,
  children,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  dismiss?: boolean // set to true to close it with the same slide-down (e.g. after a success)
  children: ReactNode
}) {
  const [closing, setClosing] = useState(false)
  const [room] = useState(() => document.querySelector('[data-sheets]') ?? document.body)
  const sheetRef = useRef<HTMLDivElement>(null)
  const pull = useRef({ id: -1, startY: 0, dy: 0 })
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  // play the slide-down, then tell the parent
  const close = useCallback(() => {
    setClosing(true)
    window.setTimeout(() => closeRef.current(), CLOSE_MS)
  }, [])

  useEffect(() => {
    if (dismiss) close()
  }, [dismiss, close])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  function down(e: PointerEvent) {
    // not from the ✕ button: capturing the pointer here would take its click away
    if ((e.target as Element).closest('button')) return
    pull.current = { id: e.pointerId, startY: e.clientY, dy: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    const p = pull.current
    if (e.pointerId !== p.id || !sheetRef.current) return
    const raw = e.clientY - p.startY
    // rubber band: pulling up past the top stretches a little, harder and harder, then springs back on release
    p.dy = Math.max(0, raw)
    const shown = raw >= 0 ? raw : -Math.min(28, Math.sqrt(-raw) * 3.2)
    sheetRef.current.style.transition = 'none'
    sheetRef.current.style.transform = `translateY(${shown}px)`
  }
  function up(e: PointerEvent) {
    const p = pull.current
    if (e.pointerId !== p.id || !sheetRef.current) return
    p.id = -1
    const el = sheetRef.current
    el.style.transition = 'transform 0.3s cubic-bezier(0.2, 1, 0.3, 1)'
    if (p.dy > 90) {
      el.style.transform = 'translateY(105%)'
      window.setTimeout(() => closeRef.current(), 200)
    } else {
      el.style.transform = ''
    }
  }

  return createPortal(
    <div className={closing ? 'app-sheet-closing' : ''}>
      <div className="app-scrim" onClick={close} aria-hidden />
      <div
        ref={sheetRef}
        className="app-sheet glass-strong"
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-sheet-title"
      >
        <div
          className="-mx-4 cursor-grab touch-none px-4 pb-1"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <div className="mx-auto h-1.5 w-10 rounded-full bg-ink-300/60" aria-hidden />
          <div className="mt-4 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 id="app-sheet-title" className="text-xl font-semibold leading-7 tracking-tight text-ink-950">
                {title}
              </h2>
              {subtitle && <p className="mt-1 text-sm leading-5 text-ink-500">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={close}
              className="btn-glass size-11 shrink-0 rounded-full p-0 text-ink-700"
              aria-label={t('Close')}
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>,
    room,
  )
}
