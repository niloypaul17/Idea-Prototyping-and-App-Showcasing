// Plays the song of a story or a post. One player for the whole app, so only one song plays at a time.
// iPhones let a page start sound only on a tap, and later only in the player that was tapped: wake() runs on the tap that
// opens a story, so its song may start by itself a moment later.
import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import type { Song, SongPart } from './extras'

export type SongState = 'off' | 'loading' | 'on' | 'blocked' | 'gone'
let now: { key: string; state: SongState } = { key: '', state: 'off' }
let part = { from: 0, len: 0 }
let el: HTMLAudioElement | undefined
const listeners = new Set<() => void>()
const tell = (key: string, state: SongState) => {
  now = { key, state }
  listeners.forEach((l) => l())
}

function player() {
  if (el) return el
  const p = (el = new Audio())
  const toStart = () => part.len && (p.currentTime = part.from)
  p.addEventListener('loadedmetadata', toStart)
  p.addEventListener('timeupdate', () => part.len && (p.currentTime >= part.from + part.len || p.currentTime < part.from - 1) && toStart())
  p.addEventListener('ended', () => now.key && (toStart(), void p.play().catch(() => undefined)))
  p.addEventListener('playing', () => now.key && tell(now.key, 'on'))
  p.addEventListener('error', () => now.key && tell(now.key, 'gone')) // renamed or removed at the source: the post works without it
  document.addEventListener('visibilitychange', () => document.hidden && stopSong())
  return p
}

export function playSong(key: string, song: SongPart) {
  const p = player()
  part = song
  tell(key, 'loading')
  if (p.dataset.src !== song.mp3) {
    p.dataset.src = song.mp3
    p.src = song.mp3
  } else p.currentTime = song.from
  p.play().catch((e: Error) => now.key === key && now.state !== 'gone' && e.name === 'NotAllowedError' && tell(key, 'blocked'))
}
/** `key`: stop only this one, not a song that was started after it */
export function stopSong(key?: string) {
  if (!now.key || (key && now.key !== key)) return
  tell('', 'off')
  el?.pause()
}
/** the story viewer's sound button; works on iPhones too, where the volume of a page cannot be set */
export const muteSongs = (off: boolean) => void (player().muted = off)
export function wake() {
  if (now.key) return
  const p = player()
  part = { from: 0, len: 0 }
  p.dataset.src = ''
  p.src = URL.createObjectURL(silence())
  void p.play().catch(() => undefined)
}
/** a tenth of a second of nothing, as a WAV file */
function silence() {
  const bytes = new Uint8Array(44 + 800).fill(128, 44)
  const v = new DataView(bytes.buffer)
  const word = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  word(0, 'RIFF'), v.setUint32(4, 836, true), word(8, 'WAVEfmt '), v.setUint32(16, 16, true), v.setUint16(20, 1, true), v.setUint16(22, 1, true)
  v.setUint32(24, 8000, true), v.setUint32(28, 8000, true), v.setUint16(32, 1, true), v.setUint16(34, 8, true), word(36, 'data'), v.setUint32(40, 800, true)
  return new Blob([bytes], { type: 'audio/wav' })
}

export const useSong = (key: string): SongState =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => (now.key === key ? now.state : 'off'),
  )

export async function findSongs(q: string): Promise<Song[]> {
  const { data, error } = await supabase.rpc('find_songs', { p_q: q })
  if (error) throw error
  return (data ?? []) as Song[]
}

/** How loud the song is along its length: `bars` numbers from 0 to 1, or null when this phone cannot read it. */
export async function loudness(mp3: string, bars: number, signal: AbortSignal): Promise<number[] | null> {
  try {
    const file = await (await fetch(mp3, { signal })).arrayBuffer()
    // 8000 samples a second is plenty for a picture and keeps a long song small in memory
    const sound = (await new OfflineAudioContext(1, 1, 8000).decodeAudioData(file)).getChannelData(0)
    const step = Math.floor(sound.length / bars)
    const loud = Array.from({ length: bars }, (_, b) => {
      let sum = 0
      for (let i = b * step; i < (b + 1) * step; i += 8) sum += sound[i] ** 2
      return Math.sqrt(sum / (step / 8))
    })
    const top = Math.max(...loud)
    return top ? loud.map((l) => l / top) : null
  } catch {
    return null
  }
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
