// Search a place by name (OpenStreetMap Nominatim, free) and pick one result.
// Used for a relay's drop-off. Shows the chosen place with a button to change it.
import { useState, type FormEvent } from 'react'
import { MapPin, Search, X } from 'lucide-react'
import { searchPlace } from '../lib/geo'
import { inputClass } from './ui'
import type { LatLng } from '../types'
import { t } from '../lib/i18n'

export type Place = { label: string; point: LatLng }

export function PlaceSearch({
  value,
  onChange,
  placeholder = 'Search a place, e.g. Mirpur 10',
}: {
  value: Place | null
  onChange: (p: Place | null) => void
  placeholder?: string
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function search(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setNote('')
    try {
      const rows = await searchPlace(query)
      setResults(rows)
      if (rows.length === 0) setNote(t('No place found. Try a nearby landmark.'))
    } catch {
      setNote(t('Place search is not reachable right now. Try again.'))
    }
    setBusy(false)
  }

  if (value)
    return (
      <div className="hairline flex h-12 items-center gap-2 rounded-[12px] bg-surface/80 px-3">
        <MapPin size={16} strokeWidth={1.75} className="shrink-0 text-accent-strong" />
        <span className="min-w-0 flex-1 truncate text-[15px] text-ink-900">{t(value.label)}</span>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="flex size-8 items-center justify-center rounded-lg text-ink-500 hover:bg-ink-100"
          aria-label={t('Change place')}
        >
          <X size={16} strokeWidth={1.75} />
        </button>
      </div>
    )

  return (
    <div>
      {/* a div, not a nested form: this sits inside other forms */}
      <div className="flex gap-2">
        <input
          className={inputClass}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void search(e)
          }}
          placeholder={placeholder}
          aria-label={t('Search a place')}
        />
        <button
          type="button"
          onClick={(e) => void search(e)}
          disabled={busy || query.trim().length < 3}
          className="btn-glass size-12 shrink-0 p-0 disabled:opacity-50"
          aria-label={t('Search')}
        >
          <Search size={18} strokeWidth={1.75} />
        </button>
      </div>
      {note && <p className="mt-1.5 text-xs text-ink-500">{note}</p>}
      {results.length > 0 && (
        <ul className="glass-lite mt-2 divide-y divide-ink-900/8 overflow-hidden rounded-[12px]">
          {results.map((r) => (
            <li key={`${r.point.lat},${r.point.lng}`}>
              <button
                type="button"
                onClick={() => {
                  onChange(r)
                  setResults([])
                }}
                className="w-full px-3 py-2.5 text-left text-sm text-ink-900 hover:bg-ink-100/50"
              >
                {t(r.label)}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1 text-[12px] text-ink-500">{t('Search by OpenStreetMap Nominatim')}</p>
    </div>
  )
}
