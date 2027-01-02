// A long video is kept in parts, because the free storage takes 50 MB a file. An original is cut at its own key frames and
// put into new files as it is: no picture and no sound is changed, only where one file ends and the next begins. Each part
// is made when it is asked for, so a phone never holds the whole video.
import type { EncodedPacket } from 'mediabunny'

export const PART_MAX = 46 * 1024 * 1024 // a little under the 48 the storage takes, for the table of contents of the file

/** One stretch from a key frame to the next. `clean`: no picture after its key frame belongs before it. */
export type Stretch = { start: number; bytes: number; clean: boolean }
export type Cut = { start: number; end: number; bytes: number }

/** Joins stretches into parts of at most `max` bytes. It ends a part before a clean key frame if it can. */
export function plan(list: Stretch[], end: number, max: number): Cut[] {
  const cuts: Cut[] = []
  for (let i = 0; i < list.length; ) {
    let bytes = 0, j = i
    while (j < list.length && (j === i || bytes + list[j].bytes <= max)) bytes += list[j++].bytes
    if (j < list.length) {
      let k = j
      while (k > i + 1 && !list[k].clean) k--
      if (list[k].clean) while (j > k) bytes -= list[--j].bytes
    }
    cuts.push({ start: list[i].start, end: j < list.length ? list[j].start : end, bytes })
    i = j
  }
  return cuts
}

export type Part = { file: File; seconds: number; share: number }

/** The parts of `f` as they were filmed; `quiet` leaves the sound out. `skip`: that many are up already. `only`: this stretch,
 *  from the full picture at or before its start. */
export async function* originalParts(f: File, ext: 'mov' | 'mp4' | 'webm', quiet = false, skip = 0, max = PART_MAX, only?: { from: number; len: number }): AsyncGenerator<Part> {
  const m = await import('mediabunny')
  const input = new m.Input({ source: new m.BlobSource(f), formats: m.ALL_FORMATS })
  try {
    const video = (await input.getPrimaryVideoTrack())!
    // newer iPhones add a second sound in a format nobody else knows; the ordinary one next to it is taken
    let audio = null
    for (const a of quiet ? [] : await input.getAudioTracks()) if (!audio && (await a.getCodec())) audio = a
    const [vCodec, vConfig, rotation, length] = [await video.getCodec(), await video.getDecoderConfig(), await video.getRotation(), await input.computeDuration()]
    if (!vCodec) throw new Error('This video cannot be opened here.')
    const aCodec = await audio?.getCodec()
    const aConfig = await audio?.getDecoderConfig()
    const vSink = new m.EncodedPacketSink(video)
    const aSink = audio && new m.EncodedPacketSink(audio)

    const first = only && ((await vSink.getKeyPacket(only.from)) ?? undefined)
    const begin = Math.max(0, first?.timestamp ?? 0)
    const end = only ? Math.min(length, begin + only.len) : length
    const cutEnd = end < length // the film goes on after the last part

    const list: Stretch[] = []
    for await (const p of vSink.packets(first, undefined, { metadataOnly: true })) {
      if (cutEnd && p.timestamp >= end) break
      if (p.type === 'key') list.push({ start: p.timestamp, bytes: 0, clean: true })
      const now = list.at(-1)
      if (!now) continue
      now.bytes += p.byteLength
      if (p.timestamp < now.start) now.clean = false
    }
    if (aSink) {
      let i = 0
      for await (const p of aSink.packets(first && ((await aSink.getPacket(begin)) ?? undefined), undefined, { metadataOnly: true })) {
        if (cutEnd && p.timestamp >= end) break
        while (i + 1 < list.length && p.timestamp >= list[i + 1].start) i++
        list[i].bytes += p.byteLength
      }
    }
    const cuts = plan(list, end, max)
    for (const [n, cut] of cuts.entries()) {
      if (n < skip) continue
      const format = ext === 'webm' ? new m.WebMOutputFormat() : ext === 'mov' ? new m.MovOutputFormat({ fastStart: 'in-memory' }) : new m.Mp4OutputFormat({ fastStart: 'in-memory' })
      const output = new m.Output({ format, target: new m.BufferTarget() })
      if (cut.bytes > max * 1.04) {
        // one stretch without a key frame that is too big for a file: only this one is recorded again
        const again = await m.Conversion.init({ input, output, tags: {}, trim: { start: cut.start, end: cut.end }, audio: { discard: quiet }, video: { forceTranscode: true, quality: new m.Quality({ bitrate: Math.round((max * 0.85 * 8) / (cut.end - cut.start)) }) }, showWarnings: false })
        if (!again.isValid || !again.utilizedTracks.some((t) => t.type === 'video')) throw new Error('This phone cannot cut that video.')
        await again.execute()
      } else {
        const v = new m.EncodedVideoPacketSource(vCodec)
        output.addVideoTrack(v, { rotation })
        const a = aCodec ? new m.EncodedAudioPacketSource(aCodec) : null
        if (a) output.addAudioTrack(a)
        await output.start()
        const sound = aSink && a ? soundOf(aSink, cut, n === cuts.length - 1 && !cutEnd) : null
        let next = await sound?.next()
        let [firstV, firstA] = [true, true]
        const addSound = async (until: number) => {
          while (next && !next.done && next.value.timestamp <= until) {
            const p = next.value
            await a!.add(p.clone({ timestamp: p.timestamp - cut.start }), firstA && aConfig ? { decoderConfig: aConfig } : undefined)
            firstA = false
            next = await sound!.next()
          }
        }
        const key = await vSink.getKeyPacket(cut.start)
        for await (const p of vSink.packets(key ?? undefined)) {
          if (p.timestamp >= cut.end && (n < cuts.length - 1 ? p.type === 'key' : cutEnd)) break
          if (p.timestamp < cut.start) continue // it needs pictures of the part before
          await addSound(p.timestamp)
          await v.add(p.clone({ timestamp: p.timestamp - cut.start }), firstV && vConfig ? { decoderConfig: vConfig } : undefined)
          firstV = false
        }
        await addSound(Infinity)
        await output.finalize()
      }
      const type = ext === 'mov' ? 'video/quicktime' : `video/${ext}`
      yield { file: new File([output.target.buffer!], `part.${ext}`, { type }), seconds: cut.end - cut.start, share: (cut.end - begin) / (end - begin) }
    }
  } finally {
    input.dispose()
  }
}

/** The sound that belongs to one part: every piece of it is in exactly one part. */
async function* soundOf(sink: { getPacket(t: number): Promise<EncodedPacket | null>; packets(from?: EncodedPacket): AsyncGenerator<EncodedPacket, void, unknown> }, cut: Cut, last: boolean) {
  const from = (await sink.getPacket(cut.start)) ?? undefined
  for await (const p of sink.packets(from)) {
    if (!last && p.timestamp >= cut.end) return
    if (p.timestamp >= Math.max(0, cut.start)) yield p // before 0: the silence an encoder puts in front
  }
}

