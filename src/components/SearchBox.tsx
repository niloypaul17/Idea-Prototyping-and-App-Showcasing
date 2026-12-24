// Search in the whole app: people, my tours, pages and things to do. Computers: a field at the top right of every page.
// Phones: the search button in the top bar opens the same field across the screen.
import { lazy, Suspense, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router'
import { Search } from 'lucide-react'
import { t } from '../lib/i18n'

const SearchGlass = lazy(() => import('./SearchGlass'))

export function SearchBox({ className = '', arrive = false, onClose }: { className?: string; arrive?: boolean; onClose?: () => void }) {
  return (
    <div className={className}>
      <Suspense
        fallback={
          <div className="flex h-12 items-center gap-2 px-4 text-[15px] text-ink-700" aria-hidden>
            <Search size={18} /> {t('Search')}
          </div>
        }
      >
        <SearchGlass arrive={arrive} onClose={onClose} />
      </Suspense>
    </div>
  )
}

export function SearchButton() {
  const [open, setOpen] = useState(false)
  const where = useLocation().key
  useEffect(() => setOpen(false), [where]) // a result was chosen
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !(e.target as HTMLInputElement).value && setOpen(false)
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open])
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t('Search')} aria-expanded={open} className="grid size-10 place-items-center rounded-full text-ink-900">
        <Search size={20} aria-hidden />
      </button>
      {open &&
        createPortal(
          <div role="dialog" aria-modal="true" aria-label={t('Search')} className="search-over">
            <button type="button" className="absolute inset-0" aria-label={t('Close search')} onClick={() => setOpen(false)} />
            <SearchBox arrive className="relative" onClose={() => setOpen(false)} />
            <p className="relative mt-3 text-center text-[14px] text-ink-900">{t('People, pages, events and things to do')}</p>
          </div>,
          document.body,
        )}
    </>
  )
}
