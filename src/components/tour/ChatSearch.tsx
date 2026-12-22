// Search inside one chat. The server can't read the messages, so this phone opens them and looks itself.
import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { Avatar } from '../ui'
import { Sheet } from '../Sheet'
import { num, t } from '../../lib/i18n'

export type Found = { id: string; who: string; photo?: string | null; when: string; text: string }

export function ChatSearch({ find, more, onMore, onPick, onClose }: { find: (q: string) => Found[]; more: boolean; onMore: () => void; onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])
  const hits = q.trim().length < 2 ? [] : find(q.trim().toLowerCase())
  return (
    <Sheet title={t('Search in this chat')} subtitle={t('This phone does the searching. Nobody else sees what you look for.')} onClose={onClose}>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-500" aria-hidden />
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Search in this chat')} placeholder={t('A word or a file name')} autoComplete="off" className="h-12 w-full rounded-[14px] border border-ink-300 bg-surface pl-10 pr-3 text-[16px] text-ink-950 placeholder:text-ink-500" />
      </div>
      {q.trim().length > 1 && <p className="mt-2 text-sm text-ink-700" role="status">{hits.length ? t('{n} found', { n: num(hits.length) }) : t('Nothing found')}</p>}
      <ul className="mt-1">
        {hits.slice(0, 50).map((h) => (
          <li key={h.id}>
            <button type="button" className="chat-pin-item" onClick={() => onPick(h.id)}>
              <Avatar name={h.who} photo={h.photo} size={32} />
              <span className="min-w-0 flex-1 text-left">
                <span className="block text-[13px] text-ink-700">{h.who} · {h.when}</span>
                <span className="line-clamp-2 text-[15px] text-ink-950">{h.text}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {more && <button type="button" className="btn-glass mt-2 h-11 w-full text-sm" onClick={onMore}>{t('Also look in older messages')}</button>}
    </Sheet>
  )
}
