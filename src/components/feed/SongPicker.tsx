// Choose a song for a story or a post: search our list of free music, listen, then slide the window to the part to use.
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, Pause, Play } from 'lucide-react'
import type { Song, SongPart } from '../../lib/extras'
import { clock, findSongs, loudness, playSong, stopSong, useSong } from '../../lib/song'
import { errorText } from '../../lib/supabase'
import { num, t } from '../../lib/i18n'
import { Button, inputClass } from '../ui'

const KEY = 'pick'
const KINDS = [['', 'For you'], ['rabindra', 'Rabindra Sangeet'], ['calm', 'Calm'], ['cinematic', 'Cinematic'], ['upbeat', 'Upbeat'], ['piano', 'Piano'], ['guitar', 'Guitar'], ['classical', 'Classical'], ['jazz', 'Jazz'], ['rock', 'Rock'], ['ambient', 'Ambient']]

export function SongPicker({ value, longest, video, onPick }: { value?: SongPart; longest: 15 | 30; video: boolean; onPick: (s?: SongPart) => void }) {
  const [q, setQ] = useState('')
  const [list, setList] = useState<Song[] | null>(null)
  const [error, setError] = useState('')
  const [cur, setCur] = useState<SongPart | undefined>(value)
  const state = useSong(KEY)
  const [heard, setHeard] = useState(0) // the song in the list being listened to

  useEffect(() => () => stopSong(KEY), [])
  useEffect(() => {
    let live = true
    const wait = setTimeout(() => void findSongs(q).then((l) => live && (setList(l), setError('')), (e) => live && setError(errorText(e))), q ? 300 : 0)
    return () => ((live = false), clearTimeout(wait))
  }, [q])

  if (cur) return <Part song={cur} longest={longest} video={video} onChange={setCur} onBack={() => (stopSong(KEY), setCur(undefined))} onDone={() => (stopSong(KEY), onPick(cur))} />
  return (
    <div className="space-y-2">
      <input className={inputClass} type="search" value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} placeholder={t('Song, artist or mood')} aria-label={t('Search a song')} />
      <div className="flex gap-1.5 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
        {KINDS.map(([word, label]) => <button key={word} type="button" aria-pressed={q === word} onClick={() => setQ(word)} className={`h-11 shrink-0 rounded-[10px] px-3 text-sm ${q === word ? 'bg-accent-tint font-medium text-accent-strong' : 'glass-lite text-ink-900'}`}>{t(label)}</button>)}
      </div>
      {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
      <ul className="max-h-64 space-y-1 overflow-y-auto" aria-busy={!list}>
        {list?.map((s) => {
          const on = heard === s.id && (state === 'on' || state === 'loading')
          return (
            <li key={s.id} className="flex items-center gap-2">
              <button type="button" aria-label={on ? t('Stop {title}', { title: s.title }) : t('Listen to {title}', { title: s.title })} onClick={() => (on ? stopSong(KEY) : (setHeard(s.id), playSong(KEY, { ...s, from: Math.min(20, (s.seconds ?? 60) / 4), len: 30 })))} className={`grid size-11 shrink-0 place-items-center rounded-[10px] bg-accent-tint text-accent-strong ${on && state === 'loading' ? 'animate-pulse' : ''}`}>
                {on ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
              </button>
              <button type="button" onClick={() => setCur({ ...s, from: Math.min(20, Math.floor((s.seconds ?? 60) / 4)), len: 15 })} className="min-h-12 min-w-0 flex-1 rounded-[10px] px-1 text-left">
                <span className="block truncate text-[15px] font-medium text-ink-950">{s.title}</span>
                <span className="block truncate text-xs text-ink-700">{s.artist} · {clock(s.seconds ?? 0)} · {s.licence}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {list?.length === 0 && <p className="text-sm text-ink-700">{t('No song with those words. Try a mood, such as calm or piano.')}</p>}
      {state === 'gone' && <p role="alert" className="text-sm text-urgent">{t('That song cannot be played now. Choose another one.')}</p>}
      <p className="text-xs leading-5 text-ink-700">{t('Free music that may be used in posts, from Wikimedia Commons. Famous film and pop songs are protected by copyright, so they are not here.')}</p>
      {value && <Button kind="secondary" className="w-full" onClick={() => onPick(undefined)}>{t('Remove the song')}</Button>}
    </div>
  )
}

const BARS = 90
function Part({ song, longest, video, onChange, onBack, onDone }: { song: SongPart; longest: number; video: boolean; onChange: (s: SongPart) => void; onBack: () => void; onDone: () => void }) {
  const [bars, setBars] = useState<number[] | null>(null)
  const state = useSong(KEY)
  const again = useRef(0)
  const whole = song.seconds ?? 60
  const playing = state === 'on' || state === 'loading'
  useEffect(() => {
    const stop = new AbortController()
    void loudness(song.mp3, BARS, stop.signal).then((b) => !stop.signal.aborted && setBars(b))
    playSong(KEY, song)
    return () => stop.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song.id])
  const move = (p: Partial<SongPart>) => {
    const next = { ...song, ...p }
    next.from = Math.max(0, Math.min(next.from, whole - next.len))
    onChange(next)
    clearTimeout(again.current)
    again.current = window.setTimeout(() => playSong(KEY, next), 250) // hear it once the finger rests
  }
  useEffect(() => () => clearTimeout(again.current), [])
  const chosen = (i: number) => (i + 0.5) / BARS >= song.from / whole && (i + 0.5) / BARS <= (song.from + song.len) / whole

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <button type="button" aria-label={t('Back to the songs')} onClick={onBack} className="grid size-11 shrink-0 place-items-center rounded-[10px] glass-lite text-ink-900"><ArrowLeft size={18} aria-hidden /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-ink-950">{song.title}</p>
          <p className="truncate text-xs text-ink-700">{song.artist} · {song.licence}</p>
        </div>
        <button type="button" aria-label={playing ? t('Stop') : t('Play this part')} onClick={() => (playing ? stopSong(KEY) : playSong(KEY, song))} className={`grid size-11 shrink-0 place-items-center rounded-[10px] bg-accent text-on-accent ${state === 'loading' ? 'animate-pulse' : ''}`}>
          {playing ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
        </button>
      </div>
      <div className="song-part" style={{ '--window': `${(song.len / whole) * 100}%` } as CSSProperties}>
        <span aria-hidden>{Array.from({ length: BARS }, (_, i) => <i key={i} className={chosen(i) ? 'is-in' : ''} style={{ height: `${bars ? 10 + bars[i] * 90 : 10}%` }} />)}</span>
        <input type="range" min={0} max={Math.max(0, whole - song.len)} step={0.5} value={song.from} onChange={(e) => move({ from: Number(e.target.value) })} aria-label={t('Where the part starts')} aria-valuetext={clock(song.from)} />
      </div>
      <p className="flex justify-between text-xs tabular-nums text-ink-700"><span>{t('From {a} to {b}', { a: clock(song.from), b: clock(song.from + song.len) })}</span><span>{clock(whole)}</span></p>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('How long')}>
        {[10, 15, 30].filter((l) => l <= longest && l < whole).map((l) => <button key={l} type="button" role="radio" aria-checked={song.len === l} onClick={() => move({ len: l })} className={`h-11 rounded-[10px] text-sm ${song.len === l ? 'bg-accent-tint font-medium text-accent-strong' : 'glass-lite text-ink-900'}`}>{t('{n} seconds', { n: num(l) })}</button>)}
      </div>
      {video && (
        <label className="flex min-h-11 items-center gap-2.5 text-sm text-ink-900">
          <input type="checkbox" checked={Boolean(song.own)} onChange={(e) => onChange({ ...song, own: e.target.checked })} className="size-5 accent-[var(--color-accent-strong)]" />
          {t('Keep the sound of the video too')}
        </label>
      )}
      <Button className="w-full" onClick={onDone}>{t('Use this part')}</Button>
    </div>
  )
}
