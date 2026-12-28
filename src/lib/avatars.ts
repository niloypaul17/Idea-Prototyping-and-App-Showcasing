// Profile photos: one per person, in the public "avatars" bucket at <my id>/<random>.jpg.
// The photo is cut to a square (CropPhoto.tsx) and made small on the phone (640 px JPEG, under 200 KB) before upload,
// so it costs almost nothing of the free storage. The old photo is deleted when a new one is set.
import imageCompression from 'browser-image-compression'
import { supabase } from './supabase'

const BUCKET = 'avatars'

/** The public link of a stored photo path, or null. */
export const avatarUrl = (path?: string | null) =>
  path ? supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : null

/** A random file name the database rule accepts: 12 letters and digits. */
export function avatarFileName(random: string) {
  const tail = random.toLowerCase().replace(/[^a-z0-9]/g, '').padEnd(12, 'x0x0x0').slice(0, 12)
  return `${tail}.jpg`
}

/** Set my profile photo, a square one from CropPhoto.tsx; returns the new path. */
export async function setAvatar(me: string, old: string | null | undefined, file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Pick a photo (JPG, PNG or WebP).')
  const small = await imageCompression(file, {
    maxSizeMB: 0.19,
    maxWidthOrHeight: 640,
    initialQuality: 0.9,
    fileType: 'image/jpeg',
    useWebWorker: false,
  })
  const path = `${me}/${avatarFileName(crypto.randomUUID())}`
  const up = await supabase.storage.from(BUCKET).upload(path, small, { contentType: 'image/jpeg' })
  if (up.error) throw up.error
  const { error } = await supabase.from('profiles').update({ avatar: path }).eq('id', me)
  if (error) {
    await supabase.storage.from(BUCKET).remove([path])
    throw error
  }
  if (old) await supabase.storage.from(BUCKET).remove([old])
  return path
}

/** Remove my profile photo (back to initials). */
export async function removeAvatar(me: string, old: string | null | undefined) {
  const { error } = await supabase.from('profiles').update({ avatar: null }).eq('id', me)
  if (error) throw error
  if (old) await supabase.storage.from(BUCKET).remove([old])
}
