// To-let photos and removing ads. Photos live in the public "listing-photos" bucket under the ad's id
// (only the person who posted the ad can add or remove them). They are made smaller on the phone first,
// and deleted when the ad is deleted or closed, so nothing is left behind.
import imageCompression from 'browser-image-compression'
import { supabase } from './supabase'
import { t } from './i18n'
import { MAX_PHOTOS, photoPath, photoSlots, type Listing } from './opportunities'

const BUCKET = 'listing-photos'

export const photoUrl = (path: string) => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl

/** a photo of an ad as a file, for a post or story about it */
export async function photoFile(path: string): Promise<File> {
  const r = await fetch(photoUrl(path))
  if (!r.ok) throw new Error(t('Could not make the picture. Check your internet and try again.'))
  const b = await r.blob()
  return new File([b], path.split('/').pop()!, { type: b.type })
}

/** Add photos to my to-let ad; returns the ad's new photo list. Extra photos beyond 6 are skipped. */
export async function addPhotos(l: Listing, files: File[]): Promise<string[]> {
  const have = l.photos ?? []
  const used = new Set(have.map((p) => Number(p.split('/')[1]?.[0])))
  const free = [...Array(MAX_PHOTOS).keys()].filter((i) => !used.has(i))
  const take = files.filter((f) => f.type.startsWith('image/')).slice(0, photoSlots(have.length, files.length))
  const added: string[] = []
  try {
    for (const [n, file] of take.entries()) {
      const small = await imageCompression(file, {
        maxSizeMB: 1,
        maxWidthOrHeight: 2048,
        fileType: 'image/jpeg',
        useWebWorker: false,
      })
      const path = photoPath(l.id, free[n], crypto.randomUUID())
      const up = await supabase.storage.from(BUCKET).upload(path, small, { contentType: 'image/jpeg' })
      if (up.error) throw up.error
      added.push(path)
    }
  } catch (e) {
    if (added.length) await supabase.storage.from(BUCKET).remove(added) // one failed: remove the ones already sent
    throw e
  }
  const photos = [...have, ...added]
  const { error } = await supabase.from('listings').update({ photos }).eq('id', l.id)
  if (error) {
    await supabase.storage.from(BUCKET).remove(added) // do not leave files the ad does not list
    throw error
  }
  return photos
}

export async function removePhoto(l: Listing, path: string): Promise<string[]> {
  const photos = (l.photos ?? []).filter((p) => p !== path)
  const { error } = await supabase.from('listings').update({ photos }).eq('id', l.id)
  if (error) throw error
  await supabase.storage.from(BUCKET).remove([path])
  return photos
}

// the photos and the applicants' CVs of an ad, removed from storage
// (throws if storage refuses, so the ad is not deleted while files it owns are left behind)
async function clearFiles(l: Listing) {
  if (l.photos?.length) {
    const { error } = await supabase.storage.from(BUCKET).remove(l.photos)
    if (error) throw error
  }
  const { data, error } = await supabase.storage.from('cvs').list(l.id, { limit: 1000 })
  if (error) throw error
  if (data?.length) {
    const { error: removeError } = await supabase.storage.from('cvs').remove(data.map((f) => `${l.id}/${f.name}`))
    if (removeError) throw removeError
  }
}

/** Done (rented, filled): hide the ad and delete its photos and CVs; the applications stay as history. */
export async function closeListing(l: Listing) {
  const { error } = await supabase.from('listings').update({ active: false, photos: [] }).eq('id', l.id)
  if (error) throw error
  await clearFiles(l)
}

/** Delete the ad for good, with its photos, CVs and applications. */
export async function deleteListing(l: Listing) {
  await clearFiles(l)
  const { error } = await supabase.from('listings').delete().eq('id', l.id)
  if (error) throw error
}
