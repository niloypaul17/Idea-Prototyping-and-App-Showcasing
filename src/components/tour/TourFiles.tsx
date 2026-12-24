// Files tab: every photo, voice note and file sent in the tour chat, newest first. Tap one to see it
// full screen and download or share it (tickets too; "My tickets" in the + menu opens the Tickets filter). They are stored
// locked (end-to-end encrypted) and opened on this phone. Deleting the chat deletes them too.
import { useEffect, useState } from 'react'
import { FileText, ImageIcon, Mic, Ticket } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import type { TourLock } from '../../lib/e2ee'
import { timeAgo } from '../../lib/format'
import { EmptyState } from '../ui'
import { openChatFile, type TourMessage } from './TourChat'
import { FileViewer, type OpenedFile } from './FileViewer'
import { t as tr } from '../../lib/i18n'

type Kind = 'all' | 'image' | 'voice' | 'file' | 'ticket'

export function TourFiles({ tourId, lock, show, tickets = false }: { tourId: string; lock: TourLock | null; show?: string | null; tickets?: boolean }) {
  const [rows, setRows] = useState<TourMessage[] | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [kind, setKind] = useState<Kind>(show === 'ticket' ? 'ticket' : 'all')
  const [viewing, setViewing] = useState<OpenedFile | null>(null)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    void supabase
      .from('tour_messages')
      .select('id, tour_id, author_id, kind, body, file_path, file_size, mime, tag, created_at')
      .eq('tour_id', tourId)
      .not('file_path', 'is', null)
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data }) => setRows((data ?? []) as TourMessage[]))
  }, [tourId])

  // names are inside the locked message; photos get a small preview
  useEffect(() => {
    if (!lock || !rows) return
    let live = true
    void (async () => {
      for (const m of rows) {
        const o = await lock.decrypt(m.body)
        if (!live) return
        setNames((n) => ({ ...n, [m.id]: o?.n || (m.kind === 'voice' ? 'Voice note' : 'File') }))
        if (m.kind === 'image') {
          const url = await openChatFile(lock, m)
          if (url && live) setThumbs((t) => ({ ...t, [m.id]: url }))
        }
      }
    })()
    return () => {
      live = false
    }
  }, [lock, rows])

  async function open(m: TourMessage) {
    if (!lock) return
    setMsg('')
    const reused = thumbs[m.id]
    const url = reused ?? (await openChatFile(lock, m))
    if (!url) return setMsg(tr('This file could not be opened on this device.'))
    setViewing({ url, name: names[m.id] ?? (m.kind === 'image' ? 'photo.jpg' : 'file'), mime: m.mime ?? 'application/octet-stream', ticket: m.tag === 'ticket', fresh: !reused })
  }

  if (rows === null) return <p className="py-6 text-center text-sm text-ink-500">{tr('Loading files…')}</p>
  const shown = rows.filter((m) => kind === 'all' || (kind === 'ticket' ? m.tag === 'ticket' : m.kind === kind))
  const FILTERS: { id: Kind; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'image', label: 'Photos' },
    { id: 'voice', label: 'Voice' },
    { id: 'file', label: 'Documents' },
    // only tours have tickets (or a group that already got one)
    ...(tickets || rows.some((m) => m.tag === 'ticket') ? [{ id: 'ticket' as const, label: 'Tickets' }] : []),
  ]

  return (
    <div className="space-y-3">
      {viewing && <FileViewer file={viewing} onClose={() => setViewing(null)} />}
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4" role="group" aria-label={tr('Show')}>
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={kind === f.id}
            onClick={() => setKind(f.id)}
            className={`tour-quick ${kind === f.id ? 'is-on' : ''}`}
          >
            {tr(f.label)}
          </button>
        ))}
      </div>
      {msg && <p className="text-sm text-urgent">{msg}</p>}
      {shown.length === 0 ? (
        <EmptyState title={tr('No files yet')}>{tickets ? tr('Photos, voice notes, tickets and documents sent in the chat show here.') : tr('Photos, voice notes and documents sent in the chat show here.')}</EmptyState>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {shown.map((m) => (
            <li key={m.id}>
              <button type="button" className="tour-file-tile" onClick={() => void open(m)} title={names[m.id]}>
                {thumbs[m.id] ? (
                  <img src={thumbs[m.id]} alt={names[m.id] ?? tr('Photo')} className="size-full object-cover" />
                ) : (
                  <span className="grid size-full place-items-center text-ink-500">
                    {m.kind === 'image' ? <ImageIcon size={22} strokeWidth={1.6} /> : m.kind === 'voice' ? <Mic size={22} strokeWidth={1.6} /> : <FileText size={22} strokeWidth={1.6} />}
                  </span>
                )}
                {m.tag === 'ticket' && (
                  <span className="tour-file-badge">
                    <Ticket size={11} strokeWidth={2.2} aria-hidden /> {tr('Ticket')}
                  </span>
                )}
              </button>
              <p className="mt-1 truncate text-xs leading-4 text-ink-700">{names[m.id] ?? '…'}</p>
              <p className="text-xs leading-3 text-ink-500">{timeAgo(m.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
