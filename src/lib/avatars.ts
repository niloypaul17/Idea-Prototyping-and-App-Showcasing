// Profile photos: one per person, in the public "avatars" bucket at <my id>/<random>.jpg.
// The photo is cut to a square and made small on the phone (640 px JPEG, under 200 KB) before upload,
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

// the middle square of the picture, so faces are not squashed
async function square(file: File): Promise<File> {
  const bmp = await createImageBitmap(file)
  const side = Math.min(bmp.width, bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  canvas.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, side, side)
  bmp.close()
  const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not read the photo'))), 'image/jpeg', 0.92))
  return new File([blob], 'photo.jpg', { type: 'image/jpeg' })
}

/** Set my profile photo; returns the new path. */
export async function setAvatar(me: string, old: string | null | undefined, file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Pick a photo (JPG, PNG or WebP).')
  const small = await imageCompression(await square(file), {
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
