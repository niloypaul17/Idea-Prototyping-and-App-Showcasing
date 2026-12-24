// The song of a post: play or stop it, and the credit its licence asks for (name, artist, licence, source).
import { useEffect, useRef } from 'react'
import { Music, Pause, Play } from 'lucide-react'
import type { SongPart } from '../../lib/extras'
import { playSong, stopSong, useSong } from '../../lib/song'
import { t } from '../../lib/i18n'

export function SongBar({ id, song }: { id: string; song: SongPart }) {
  const state = useSong(id)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const see = new IntersectionObserver(([e]) => !e.isIntersecting && stopSong(id)) // scrolled away
    if (box.current) see.observe(box.current)
    return () => (see.disconnect(), stopSong(id))
  }, [id])
  const playing = state === 'on' || state === 'loading'
  return (
    <div ref={box} className="mt-2 flex items-center gap-2.5 rounded-[14px] border border-ink-300 bg-surface/70 p-2">
      <button type="button" aria-label={playing ? t('Stop the song') : t('Play the song')} disabled={state === 'gone'} onClick={() => (playing ? stopSong(id) : playSong(id, song))} className={`grid size-11 shrink-0 place-items-center rounded-[10px] bg-accent text-on-accent disabled:opacity-40 ${state === 'loading' ? 'animate-pulse' : ''}`}>
        {playing ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
      </button>
      <SongCredit song={song} gone={state === 'gone'} />
    </div>
  )
}

export function SongCredit({ song, gone }: { song: SongPart; gone?: boolean }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-ink-950"><Music size={14} aria-hidden className="shrink-0" /> <span className="truncate">{song.title}</span></p>
      <p className="truncate text-xs text-ink-700">
        {gone ? t('This song is not available any more.') : (
          <>
            {song.artist} · <a href={song.page} target="_blank" rel="noopener noreferrer" className="underline">{t('Part of the song')}</a>
            {' · '}
            {song.licence_url ? <a href={song.licence_url} target="_blank" rel="noopener noreferrer license" className="underline">{song.licence}</a> : song.licence}
          </>
        )}
      </p>
    </div>
  )
}
