// Photos for Relay Chain: the item when it is posted, and the proof at each hand-over.
// Private bucket "relay-photos"; only the people in that relay (and the admins) can open them.
import imageCompression from 'browser-image-compression'
import { supabase } from './supabase'

/** Shrink to ~150 KB (saves mobile data and our free storage), upload, return the stored path. */
export async function uploadRelayPhoto(postId: string, file: File): Promise<string> {
  const small = await imageCompression(file, {
    maxSizeMB: 0.15,
    maxWidthOrHeight: 1024,
    useWebWorker: false, // the worker mode would load code from a CDN, which our CSP blocks
  })
  const path = `${postId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage
    .from('relay-photos')
    .upload(path, small, { contentType: 'image/jpeg' })
  if (error) throw error
  return path
}

export async function relayPhotoUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from('relay-photos').createSignedUrl(path, 3600)
  return data?.signedUrl ?? null
}
