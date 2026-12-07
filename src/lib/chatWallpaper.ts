// A photo as the tour chat's background, kept ONLY on this phone (like a WhatsApp wallpaper).
// It never leaves the device, so the end-to-end encrypted chat stays private and it costs no storage.
// The photo is made small first (1280 px JPEG, at most about 250 KB) and saved in localStorage.
import { useEffect, useState } from 'react'
import imageCompression from 'browser-image-compression'

const key = (tourId: string) => `hm-chat-photo:${tourId}`
const EVENT = 'hm-chat-photo'

export function getWallpaper(tourId: string): string | null {
  try {
    return localStorage.getItem(key(tourId))
  } catch {
    return null
  }
}

export async function setWallpaper(tourId: string, file: File) {
  if (!file.type.startsWith('image/')) throw new Error('Pick a photo (JPG, PNG or WebP).')
  const small = await imageCompression(file, { maxSizeMB: 0.25, maxWidthOrHeight: 1280, fileType: 'image/jpeg', useWebWorker: false })
  const url = await imageCompression.getDataUrlFromFile(small)
  try {
    localStorage.setItem(key(tourId), url)
  } catch {
    throw new Error('This phone has no room left for the photo. Remove another chat photo first.')
  }
  window.dispatchEvent(new Event(EVENT))
}

export function clearWallpaper(tourId: string) {
  localStorage.removeItem(key(tourId))
  window.dispatchEvent(new Event(EVENT))
}

/** The chat photo of this tour on this phone, updated when it changes. */
export function useWallpaper(tourId: string) {
  const [url, setUrl] = useState(() => getWallpaper(tourId))
  useEffect(() => {
    const update = () => setUrl(getWallpaper(tourId))
    update()
    window.addEventListener(EVENT, update)
    return () => window.removeEventListener(EVENT, update)
  }, [tourId])
  return url
}
