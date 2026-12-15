// A photo as the tour chat's background, shared with everyone in the tour and kept the same on every
// device. It is locked with the tour key (end-to-end, like every chat file) and saved in the private
// tour-files bucket as <tour id>/<uuid>.w<key version>. The newest such file is the background; each
// phone downloads it, opens it with its tour key and shows it. The server never sees the photo.
import { useCallback, useEffect, useState } from 'react'
import imageCompression from 'browser-image-compression'
import { supabase } from './supabase'
import type { TourLock } from './e2ee'

const EVENT = 'hm-chat-photo'
const EXT = /\.w(\d{1,3})$/

/** Find the newest background file of this tour and open it. Returns a link for CSS, or null. */
export async function loadWallpaper(tourId: string, lock: TourLock): Promise<string | null> {
  const { data } = await supabase.storage
    .from('tour-files')
    .list(tourId, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } }) // no `search`: it only matches the start of a name
  const file = (data ?? []).find((f) => EXT.test(f.name))
  if (!file) return null
  const version = Number(EXT.exec(file.name)![1])
  const { data: blob } = await supabase.storage.from('tour-files').download(`${tourId}/${file.name}`)
  if (!blob) return null
  const plain = await lock.decryptFile(blob, `e2e1:${version}:`)
  return plain ? URL.createObjectURL(new Blob([plain], { type: 'image/jpeg' })) : null
}

export async function setWallpaper(tourId: string, lock: TourLock, file: File) {
  if (!file.type.startsWith('image/')) throw new Error('Pick a photo (JPG, PNG or WebP).')
  if (!lock.version) throw new Error('The chat is still setting up. Try again in a moment.')
  const small = await imageCompression(file, { maxSizeMB: 0.35, maxWidthOrHeight: 1280, fileType: 'image/jpeg', useWebWorker: false })
  const locked = await lock.encryptFile(small)
  const path = `${tourId}/${crypto.randomUUID()}.w${lock.version}`
  const { error } = await supabase.storage.from('tour-files').upload(path, locked, { contentType: 'application/octet-stream' })
  if (error) throw error
  window.dispatchEvent(new Event(EVENT))
}

/** Remove the background (the files you or an admin may delete). */
export async function clearWallpaper(tourId: string) {
  const { data } = await supabase.storage.from('tour-files').list(tourId, { limit: 100 })
  const names = (data ?? []).filter((f) => EXT.test(f.name)).map((f) => `${tourId}/${f.name}`)
  if (names.length) await supabase.storage.from('tour-files').remove(names)
  window.dispatchEvent(new Event(EVENT))
}

/** The shared chat photo of this tour, refreshed when it changes or a key arrives. */
export function useWallpaper(tourId: string, lock: TourLock | null, tick = 0) {
  const [url, setUrl] = useState<string | null>(null)
  const refresh = useCallback(() => {
    if (!lock) return
    void loadWallpaper(tourId, lock)
      .then((u) => setUrl(u))
      .catch(() => {})
  }, [tourId, lock])
  useEffect(() => {
    refresh()
    window.addEventListener(EVENT, refresh)
    const t = window.setInterval(refresh, 60_000) // pick up a photo someone else just chose
    return () => {
      window.removeEventListener(EVENT, refresh)
      window.clearInterval(t)
    }
  }, [refresh, tick])
  return url
}
