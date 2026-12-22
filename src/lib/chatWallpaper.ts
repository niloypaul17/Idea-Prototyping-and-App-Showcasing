// A photo as the tour chat's background, shared with everyone in the tour and kept the same on every
// device. It is locked with the tour key (end-to-end, like every chat file) and saved in the private
// tour-files bucket as <tour id>/<uuid>.w<key version>. The newest such file is the background; each
// phone downloads it, opens it with its tour key and shows it. The server never sees the photo.
import { useCallback, useEffect, useState } from 'react'
import imageCompression from 'browser-image-compression'
import { supabase } from './supabase'
import type { TourLock } from './e2ee'

// Two kinds of locked picture live beside the messages: the chat background (".w<version>") and the group's
// round picture (".g<version>"). Same lock, same bucket, same code; only the tag and the size differ.
export type Slot = 'w' | 'g'
const SLOT = {
  w: { event: 'hm-chat-photo', ext: /\.w(\d{1,3})$/, maxMB: 0.35, maxPx: 1280 },
  g: { event: 'hm-group-photo', ext: /\.g(\d{1,3})$/, maxMB: 0.06, maxPx: 320 },
}

/** Find the newest background file of this tour and open it. Returns a link for CSS, or null. */
export async function loadWallpaper(tourId: string, lock: TourLock, slot: Slot = 'w'): Promise<string | null> {
  const EXT = SLOT[slot].ext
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

export async function setWallpaper(tourId: string, lock: TourLock, file: File, slot: Slot = 'w') {
  if (!file.type.startsWith('image/')) throw new Error('Pick a photo (JPG, PNG or WebP).')
  if (!lock.version) throw new Error('The chat is still setting up. Try again in a moment.')
  const small = await imageCompression(file, { maxSizeMB: SLOT[slot].maxMB, maxWidthOrHeight: SLOT[slot].maxPx, fileType: 'image/jpeg', useWebWorker: false })
  const locked = await lock.encryptFile(small)
  const path = `${tourId}/${crypto.randomUUID()}.${slot}${lock.version}`
  const { error } = await supabase.storage.from('tour-files').upload(path, locked, { contentType: 'application/octet-stream' })
  if (error) throw error
  await clearWallpaper(tourId, slot, path) // keep only the newest, so old pictures do not fill the free storage
  window.dispatchEvent(new Event(SLOT[slot].event))
}

/** Remove the background (the files you or an admin may delete). */
export async function clearWallpaper(tourId: string, slot: Slot = 'w', keep?: string) {
  const EXT = SLOT[slot].ext
  const { data } = await supabase.storage.from('tour-files').list(tourId, { limit: 100 })
  const names = (data ?? []).map((f) => `${tourId}/${f.name}`).filter((n) => EXT.test(n) && n !== keep)
  if (names.length) await supabase.storage.from('tour-files').remove(names)
  if (!keep) window.dispatchEvent(new Event(SLOT[slot].event))
}

/** The shared chat photo of this tour, refreshed when it changes or a key arrives. */
export function useWallpaper(tourId: string, lock: TourLock | null, tick = 0, slot: Slot = 'w') {
  const [url, setUrl] = useState<string | null>(null)
  const refresh = useCallback(() => {
    if (!lock) return
    void loadWallpaper(tourId, lock, slot)
      .then((u) => setUrl(u))
      .catch(() => {})
  }, [tourId, lock, slot])
  useEffect(() => {
    refresh()
    window.addEventListener(SLOT[slot].event, refresh)
    const t = window.setInterval(refresh, 60_000) // pick up a photo someone else just chose
    return () => {
      window.removeEventListener(SLOT[slot].event, refresh)
      window.clearInterval(t)
    }
  }, [refresh, tick])
  return url
}
