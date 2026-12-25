// Gets a chosen photo or video ready for the feed. Every file becomes a copy that all browsers can show, and, when it
// adds something, the untouched original (full quality, HDR) next to it. Only the place it was taken is blanked in it.
// A small picture goes along too: the feed shows that one first (of a video its first picture), so nobody waits for megabytes.
import imageCompression from 'browser-image-compression'
import { dropPhotoPlace, dropVideoPlace } from './dropPlace'

export type Ready = { shown: File; original?: File; small?: File; w?: number; h?: number }
const MB = 1024 * 1024
const SMALL = 0.2 // MB
const COPY_MAX = 9.5 * MB // for one video; the AI check reads the copies of one post in one go
export const ORIGINAL_MAX = 49 * MB // the free storage takes 50 MB a file

/** Safari 17 or newer, and every browser on an iPhone or iPad with iOS 17+: they open HEIC, others do not. */
export const opensHeic = () =>
  CSS.supports('font', '-apple-system-body') && Number(/(?:OS |Version\/)(\d+)/.exec(navigator.userAgent.replace(/Mac OS X \d+/, ''))?.[1] ?? 0) >= 17

/** An iPhone turns photos into JPEG (and drops the HDR) unless HEIC is asked for by name. */
export const pickTypes = () => (opensHeic() ? 'image/heic,image/heif,image/*,video/*' : 'image/*,video/*')

class TooLong extends Error {}
const isVideo = (f: File) => f.type.startsWith('video/')
const named = (b: Blob, ext: string, type: string) => new File([b], `file.${ext}`, { type })

/** Redrawn as a JPEG: also drops everything hidden in the file. */
export const redraw = (f: File, maxSizeMB: number, maxWidthOrHeight: number) =>
  // on the page itself: the library's worker loads code from outside, which our security rules block
  imageCompression(f, { maxSizeMB, maxWidthOrHeight, initialQuality: 0.92, fileType: 'image/jpeg', useWebWorker: false })

/** The photo itself without its place, or null when it is not a JPEG or HEIC. */
export async function originalPhoto(f: File): Promise<File | null> {
  if (f.size > 25 * MB) return null
  const b = dropPhotoPlace(new Uint8Array(await f.arrayBuffer()))
  if (!b) return null
  return b[0] === 0xff ? named(new Blob([b as BlobPart]), 'jpg', 'image/jpeg') : named(new Blob([b as BlobPart]), 'heic', 'image/heic')
}

async function photo(f: File): Promise<Ready> {
  const original = await originalPhoto(f)
  if (original?.type === 'image/jpeg' && original.size < 0.8 * MB) return { shown: original } // small already
  const shown = named(await redraw(f, 0.8, 2048), 'jpg', 'image/jpeg')
  return original ? { shown, original } : { shown }
}

/** The same video without its sound. The picture is taken over as it is: nothing is lost, and it takes a moment. */
async function withoutSound(f: File): Promise<File> {
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, MovOutputFormat, Mp4OutputFormat, Output, WebMOutputFormat } = await import('mediabunny')
  const input = new Input({ source: new BlobSource(f), formats: ALL_FORMATS })
  try {
    const format = f.type === 'video/webm' ? new WebMOutputFormat() : /quicktime/.test(f.type) ? new MovOutputFormat({ fastStart: 'in-memory' }) : new Mp4OutputFormat({ fastStart: 'in-memory' })
    const output = new Output({ format, target: new BufferTarget() })
    const work = await Conversion.init({ input, output, tags: {}, audio: { discard: true }, showWarnings: false })
    if (work.isValid && work.utilizedTracks.some((t) => t.type === 'video')) {
      await work.execute()
      if (output.target.buffer) return new File([output.target.buffer], f.name, { type: f.type })
    }
  } catch (e) {
    console.warn('video sound:', e)
  } finally {
    input.dispose()
  }
  throw new Error('The sound of that video could not be taken out. Post it with its sound, or choose another video.') // never send it with the sound
}

async function video(f: File, onProgress: (share: number) => void, max: number): Promise<Ready> {
  const webm = f.type === 'video/webm'
  const ext = webm ? 'webm' : /quicktime/.test(f.type) || /\.mov$/i.test(f.name) ? 'mov' : 'mp4'
  const clean = webm ? f : await dropVideoPlace(f)
  const original = clean && named(clean, ext, ext === 'mov' ? 'video/quicktime' : `video/${ext}`)
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, Quality } = await import('mediabunny')
  document.documentElement.dataset.working = '' // the page behind rests (index.css): the video is ready in half the time
  const input = new Input({ source: new BlobSource(f), formats: ALL_FORMATS })
  try {
    const track = await input.getPrimaryVideoTrack()
    const codec = await track?.getCodec()
    const plays = codec === 'avc' ? ext === 'mp4' && !(await track!.hasHighDynamicRange()) : webm
    if (original && plays && original.size <= max) return { shown: original }

    if (track && 'VideoEncoder' in window) {
      const [w, h, seconds] = [await track.getDisplayWidth(), await track.getDisplayHeight(), await input.computeDuration()]
      if (seconds > 32) throw new TooLong('The video is longer than 30 seconds.')
      const bitrate = Math.min(5_000_000, (max * 0.9 * 8) / Math.max(1, seconds) - 200_000)
      // with little room (several videos in one post) fewer dots look better than many blurred ones
      const scale = Math.min(1, (bitrate > 1_800_000 ? 1080 : bitrate > 900_000 ? 720 : 540) / Math.min(w, h))
      const even = (n: number) => Math.round((n * scale) / 2) * 2
      const canvas = document.createElement('canvas')
      canvas.width = even(w)
      canvas.height = even(h)
      const ctx = canvas.getContext('2d', { alpha: false })!
      const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
      const work = await Conversion.init({
        input,
        output,
        tags: {}, // no place, no phone model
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
      })
      if (work.isValid && work.utilizedTracks.some((t) => t.type === 'video')) {
        work.onProgress = onProgress
        await work.execute()
        const made = (output.target as InstanceType<typeof BufferTarget>).buffer
        if (made && made.byteLength <= max * 1.05)
          return { shown: named(new Blob([made]), 'mp4', 'video/mp4'), ...(original && !webm && original.size <= ORIGINAL_MAX ? { original } : {}) }
      }
    }
  } catch (e) {
    if (e instanceof TooLong) throw e
    console.warn('video copy:', e) // this phone cannot make one: the file itself, if it is small enough
  } finally {
    input.dispose()
    delete document.documentElement.dataset.working
  }
  if (original && original.size <= max) return { shown: original }
  throw new Error('This phone cannot make that video smaller. Trim it, or record it in 1080p.')
}

/** The small picture and the size of a copy; empty when this phone cannot read it: then the feed shows the copy itself. */
async function smallOf(f: File): Promise<Pick<Ready, 'small' | 'w' | 'h'>> {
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
      const c = (await new CanvasSink(track, { width: Math.round(w * scale) }).getCanvas(await track.getFirstTimestamp()))!.canvas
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

export async function getReady(f: File, onProgress: (share: number) => void = () => undefined, max = COPY_MAX, quiet = false): Promise<Ready> {
  const ready = isVideo(f) ? await video(quiet ? await withoutSound(f) : f, onProgress, max) : await photo(f)
  return { ...ready, ...(await smallOf(ready.shown)) }
}

/** How big the copy of each video may get, so everything of one post fits in one AI check (14 MB; a photo takes up to 0.8,
 *  a small picture up to 0.2). */
export function videoRoom(files: File[]) {
  const videos = files.filter(isVideo).length
  return Math.min(COPY_MAX, ((13 - 0.8 * (files.length - videos) - SMALL * files.length) * MB) / Math.max(1, videos))
}

/** The best file this browser can open: the original, or the copy. */
export const best = (m: { path: string; hd?: string }) => (m.hd && (!m.hd.endsWith('.heic') || opensHeic()) ? m.hd : m.path)

/** Stories play the original only where HDR can be seen, and not when the phone saves data. */
export const hdrScreen = () =>
  matchMedia('(dynamic-range: high)').matches && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData
