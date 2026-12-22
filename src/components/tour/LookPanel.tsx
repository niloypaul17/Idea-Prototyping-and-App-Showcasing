// The chat's background, photo and one-tap emoji: the same for everyone in the chat (event chats and private chats).
import { useRef, useState } from 'react'
import { ImagePlus, LoaderCircle } from 'lucide-react'
import { clearWallpaper, setWallpaper, useWallpaper } from '../../lib/chatWallpaper'
import type { TourLock } from '../../lib/e2ee'
import { errorText, supabase } from '../../lib/supabase'
import { CHAT_BACKGROUNDS } from '../../lib/tourChat'
import type { Tour as TourT } from '../../types'
import { Notice } from '../ui'
import { QUICK_EMOJI } from './EmojiPicker'
import { t as tr } from '../../lib/i18n'

// A photo behind this chat, the same for everyone in it (locked like the messages).
function WallpaperPicker({ tourId, lock }: { tourId: string; lock: TourLock | null }) {
  const wall = useWallpaper(tourId, lock)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold text-ink-950">{tr('Chat photo')}</h3>
      <p className="mb-2 text-xs text-ink-500">{tr('Put a photo behind this chat. Everyone here sees the same one, on every device. It is locked like the messages.')}</p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="chat-bg-preview grid w-20! shrink-0 place-items-center overflow-hidden text-ink-500"
          style={wall ? { background: `url("${wall}") center / cover` } : undefined}
          aria-label={wall ? tr('Change the chat photo') : tr('Choose a chat photo')}
        >
          {!wall && (busy ? <LoaderCircle size={18} className="animate-spin" /> : <ImagePlus size={20} strokeWidth={1.6} />)}
        </button>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <button type="button" className="font-medium text-accent-strong" disabled={busy} onClick={() => input.current?.click()}>
            {wall ? tr('Change photo') : tr('Choose a photo')}
          </button>
          {wall && (
            <button type="button" className="text-ink-500 hover:text-urgent" onClick={() => void clearWallpaper(tourId)}>
              {tr('Remove')}
            </button>
          )}
        </div>
      </div>
      {error && <p className="mt-1 text-xs text-urgent">{error}</p>}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          setBusy(true)
          setError('')
          const job = lock ? setWallpaper(tourId, lock, f) : Promise.reject(new Error('The chat is still setting up. Try again in a moment.'))
          job
            .catch((err: Error) => setError(errorText(err)))
            .finally(() => setBusy(false))
        }}
      />
    </section>
  )
}

export function LookPanel({ tour, lock, onSaved }: { tour: TourT; lock: TourLock | null; onSaved: (t: Partial<TourT>) => void }) {
  const [error, setError] = useState('')
  async function save(bg: string | null, emoji: string | null) {
    setError('')
    const { error } = await supabase.rpc('set_tour_chat_look', { p_tour: tour.id, p_bg: bg, p_emoji: emoji })
    if (error) return setError(errorText(error))
    onSaved({ ...(bg ? { chat_bg: bg } : {}), ...(emoji ? { chat_emoji: emoji } : {}) })
  }
  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-500">{tr('Everyone here sees the same theme and emoji. Anyone can change them.')}</p>
      <section>
        <h3 className="mb-2 text-sm font-semibold text-ink-950">{tr('Background')}</h3>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={tr('Chat background')}>
          {CHAT_BACKGROUNDS.map((b) => {
            const on = (tour.chat_bg ?? 'plain') === b.id
            return (
              <button
                key={b.id}
                type="button"
                role="radio"
                aria-checked={on}
                className={`chat-bg-swatch ${on ? 'is-on' : ''}`}
                onClick={() => void save(b.id, null)}
              >
                <span className="chat-bg-preview" style={{ background: b.css === 'transparent' ? 'var(--color-paper)' : b.css }}>
                  <span className={`chat-bg-dot ${b.dark ? 'is-dark' : ''}`} />
                  <span className="chat-bg-dot is-mine" />
                </span>
                <span className="text-xs text-ink-700">{tr(b.label)}</span>
              </button>
            )
          })}
        </div>
      </section>
      <WallpaperPicker tourId={tour.id} lock={lock} />
      <section>
        <h3 className="mb-2 text-sm font-semibold text-ink-950">{tr('One-tap emoji')}</h3>
        <p className="mb-2 text-xs text-ink-500">{tr('The button next to the message box sends it with one tap.')}</p>
        <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label={tr('One-tap emoji')}>
          {QUICK_EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              role="radio"
              aria-checked={(tour.chat_emoji ?? '👍') === e}
              className={`chat-emoji-choice ${(tour.chat_emoji ?? '👍') === e ? 'is-on' : ''}`}
              onClick={() => void save(null, e)}
            >
              {e}
            </button>
          ))}
        </div>
      </section>
      {error && <Notice>{error}</Notice>}
    </div>
  )
}
