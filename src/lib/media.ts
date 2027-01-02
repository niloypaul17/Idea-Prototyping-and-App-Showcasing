// Gets a chosen photo or video ready for the feed. Every file becomes a copy that all browsers can show, and, when it
// adds something, the untouched original (full quality, HDR) next to it. Only the place it was taken is blanked in it.
// A small picture goes along too: the feed shows that one first (of a video its first picture), so nobody waits for megabytes.
import imageCompression from 'browser-image-compression'
import { dropPhotoPlace, dropVideoPlace } from './dropPlace'
import { STORY_SECONDS } from './storyCut'
import { PART_MAX, originalParts, type Part } from './videoParts'

/** A long film: its parts, made one at a time. `skip`: that many are up already. */
export type Parts = (skip: number) => AsyncGenerator<Part>
export type Ready = { shown: File | Parts; original?: File | Parts; small?: File; w?: number; h?: number }
const MB = 1024 * 1024
const SMALL = 0.2 // MB
const COPY_MAX = 9.5 * MB // a copy this small is read by the AI at once; a longer film waits some minutes for it
const ORIGINAL_MAX = 49 * MB // the free storage takes 50 MB a file, and a photo cannot be cut

/** Safari 17 or newer, and every browser on an iPhone or iPad with iOS 17+: they open HEIC, others do not. */
export const opensHeic = () =>
  CSS.supports('font', '-apple-system-body') && Number(/(?:OS |Version\/)(\d+)/.exec(navigator.userAgent.replace(/Mac OS X \d+/, ''))?.[1] ?? 0) >= 17

/** An iPhone turns photos into JPEG (and drops the HDR) unless HEIC is asked for by name. */
export const pickTypes = () => (opensHeic() ? 'image/heic,image/heif,image/*,video/*' : 'image/*,video/*')

const isVideo = (f: File) => f.type.startsWith('video/')
const named = (b: Blob, ext: string, type: string) => new File([b], `file.${ext}`, { type })

/** Redrawn as a JPEG: also drops everything hidden in the file. */
export const redraw = (f: File, maxSizeMB: number, maxWidthOrHeight?: number, initialQuality = 0.92) =>
  // on the page itself: the library's worker loads code from outside, which our security rules block
  imageCompression(f, { maxSizeMB, maxWidthOrHeight, initialQuality, fileType: 'image/jpeg', useWebWorker: false })

/** The photo itself without its place, or null when it is not a JPEG or HEIC. */
export async function originalPhoto(f: File): Promise<File | null> {
  if (f.size > ORIGINAL_MAX) return null
  const b = dropPhotoPlace(new Uint8Array(await f.arrayBuffer()))
  if (!b) return null
  return b[0] === 0xff ? named(new Blob([b as BlobPart]), 'jpg', 'image/jpeg') : named(new Blob([b as BlobPart]), 'heic', 'image/heic')
}

async function photo(f: File): Promise<Ready> {
  // a PNG, a WebP or a photo too big for the storage: as large as it is, hardly compressed
  const original = (await originalPhoto(f)) ?? (f.type === 'image/gif' ? null : await redraw(f, 46, undefined, 0.96).then((b) => named(b, 'jpg', 'image/jpeg'), () => null))
  if (original?.type === 'image/jpeg' && original.size < 0.8 * MB) return { shown: original } // small already
  const shown = named(await redraw(f, 0.8, 2048), 'jpg', 'image/jpeg')
  return original ? { shown, original } : { shown }
}

const PLAIN = 5_000_000 // bits a second a phone line in the city can follow; heavier films get a copy
const LEAST = 2_500_000 // a copy is 1080p and never blurrier than this, however long the film is

/** `from`: a story starts here if the film is longer than a story may be */
async function video(f: File, onProgress: (share: number) => void, room: number, quiet: boolean, from?: number): Promise<Ready> {
  const webm = f.type === 'video/webm' || /\.webm$/i.test(f.name)
  const ext = webm ? 'webm' : /quicktime/.test(f.type) || /\.mov$/i.test(f.name) ? 'mov' : 'mp4'
  const { ALL_FORMATS, BlobSource, Input } = await import('mediabunny')
  document.documentElement.dataset.working = '' // the page behind rests (index.css): the video is ready in half the time
  const input = new Input({ source: new BlobSource(f), formats: ALL_FORMATS })
  let original: File | Parts | undefined
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new Error('This video cannot be opened here.')
    const all = await input.computeDuration()
    const only = from === undefined || all <= STORY_SECONDS + 0.5 ? undefined : { from, len: STORY_SECONDS }
    const seconds = only ? Math.min(only.len, all - only.from) : all
    // as it was filmed, without its place. One file if it is small enough, otherwise it is cut
    if (f.size <= PART_MAX && !quiet && !only) {
      const clean = webm ? f : await dropVideoPlace(f)
      if (clean) original = named(clean, ext, ext === 'mov' ? 'video/quicktime' : `video/${ext}`)
    }
    original ??= (skip) => originalParts(f, ext, quiet, skip, PART_MAX, only)
    const plays = webm || ((await track.getCodec()) === 'avc' && ext === 'mp4' && !(await track.hasHighDynamicRange()))
    const size = (f.size * seconds) / Math.max(1, all)
    if (plays && (size <= room || (size * 8) / Math.max(1, seconds) <= PLAIN)) return { shown: original }

    try {
      const shown = await copyOf(f, seconds, [await track.getDisplayWidth(), await track.getDisplayHeight()], room, quiet, onProgress, only?.from)
      if (shown) return { shown, original }
    } catch (e) {
      console.warn('video copy:', e) // this phone cannot make one: the film itself goes up alone
    }
    return { shown: original }
  } finally {
    input.dispose()
    delete document.documentElement.dataset.working
  }
}

/** A copy every browser can play (H.264, normal colours). Long ones are made in parts, one after the other. */
async function copyOf(f: File, seconds: number, [w, h]: number[], room: number, quiet: boolean, onProgress: (share: number) => void, from?: number): Promise<File | Parts | null> {
  if (!('VideoEncoder' in window)) return null
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, Quality } = await import('mediabunny')
  const bitrate = Math.round(Math.min(PLAIN, Math.max(LEAST, (room * 0.9 * 8) / Math.max(1, seconds) - 200_000)))
  const scale = Math.min(1, 1080 / Math.min(w, h))
  const even = (n: number) => Math.round((n * scale) / 2) * 2
  const step = Math.floor((PART_MAX * 0.85 * 8) / (bitrate + 200_000)) // seconds in one part
  const count = Math.max(1, Math.ceil(seconds / step))

  const make = async (n: number, progress?: (share: number) => void) => {
    const input = new Input({ source: new BlobSource(f), formats: ALL_FORMATS })
    try {
      const sound = !quiet && (await input.getAudioTracks()).length > 0
      const canvas = document.createElement('canvas')
      canvas.width = even(w)
      canvas.height = even(h)
      const ctx = canvas.getContext('2d', { alpha: false })!
      const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
      const work = await Conversion.init({
        input,
        output,
        tags: {}, // no place, no phone model
        ...(count > 1 || from !== undefined ? { trim: { start: (from ?? 0) + n * step, end: (from ?? 0) + Math.min(seconds, (n + 1) * step) } } : {}),
        audio: { discard: quiet },
        video: {
          codec: 'avc',
          forceTranscode: true,
          frameRate: 30,
          quality: new Quality({ bitrate }),
          // drawn on a canvas, which turns HDR colours into normal ones; without it the copy looks grey
          process: (frame) => (frame.draw(ctx, 0, 0, canvas.width, canvas.height), canvas),
          processedWidth: canvas.width,
          processedHeight: canvas.height,
        },
        showWarnings: false,
      })
      // a sound this browser cannot write would be left out without a word: then no copy, the film itself is played
      if (!work.isValid || !work.utilizedTracks.some((t) => t.type === 'video') || (sound && !work.utilizedTracks.some((t) => t.type === 'audio'))) return null
      if (progress) work.onProgress = progress
      await work.execute()
      const made = output.target.buffer
      return made && made.byteLength <= PART_MAX * 1.04 ? named(new Blob([made]), 'mp4', 'video/mp4') : null
    } finally {
      input.dispose()
    }
  }
  const first = await make(0, onProgress) // tells at once if this phone can do it
  if (!first || count === 1) return first
  return async function* (skip) {
    for (let n = skip; n < count; n++) {
      const file = n === 0 ? first : await make(n)
      if (!file) throw new Error('This phone could not finish the video. Try again.')
      yield { file, seconds: Math.min(seconds, (n + 1) * step) - n * step, share: (n + 1) / count }
    }
  }
}

/** The small picture and the size of a copy; empty when this phone cannot read it: then the feed shows the copy itself. */
async function smallOf(f: File, from?: number): Promise<Pick<Ready, 'small' | 'w' | 'h'>> {
  try {
    if (!isVideo(f)) {
      const { width: w, height: h } = await createImageBitmap(f)
      return f.size <= SMALL * MB ? { w, h } : { w, h, small: await redraw(f, SMALL, 1280) }
    }
    const { ALL_FORMATS, BlobSource, CanvasSink, Input } = await import('mediabunny')
    const input = new Input({ source: new BlobSource(f), formats: ALL_FORMATS })
    try {
      const track = (await input.getPrimaryVideoTrack())!
      const [w, h] = [await track.getDisplayWidth(), await track.getDisplayHeight()]
      const scale = Math.min(1, 1280 / Math.max(w, h))
      const c = (await new CanvasSink(track, { width: Math.round(w * scale) }).getCanvas(from ?? (await track.getFirstTimestamp())))!.canvas
      const first = 'convertToBlob' in c ? await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 }) : await new Promise<Blob | null>((done) => c.toBlob(done, 'image/jpeg', 0.9))
      return { w, h, small: await redraw(named(first!, 'jpg', 'image/jpeg'), SMALL, 1280) }
    } finally {
      input.dispose()
    }
  } catch (e) {
    console.warn('small picture:', e)
    return {}
  }
}

export async function getReady(f: File, onProgress: (share: number) => void = () => undefined, max = COPY_MAX, quiet = false, from?: number): Promise<Ready> {
  const ready = isVideo(f) ? await video(f, onProgress, max, quiet, from) : await photo(f)
  return { ...ready, ...(await smallOf(ready.shown instanceof File ? ready.shown : f, ready.shown instanceof File ? undefined : from)) }
}

/** How big the copy of each video should be, so everything of one post fits in one quick AI check (14 MB; a photo takes up
 *  to 0.8, a small picture up to 0.2). A film too long for that gets a bigger copy and a slower check. */
export function videoRoom(files: File[]) {
  const videos = files.filter(isVideo).length
  return Math.min(COPY_MAX, ((13 - 0.8 * (files.length - videos) - SMALL * files.length) * MB) / Math.max(1, videos))
}

/** The best file this browser can open: the original, or the copy. */
export const best = (m: { path: string; hd?: string }) => (m.hd && (!m.hd.endsWith('.heic') || opensHeic()) ? m.hd : m.path)

/** Stories play the original only where HDR can be seen, and not when the phone saves data. */
export const hdrScreen = () =>
  matchMedia('(dynamic-range: high)').matches && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData
