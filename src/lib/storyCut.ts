// The 90 seconds of a long video that go into a story (feed/StoryCut.tsx). The cutting itself: originalParts in videoParts.ts.
export const STORY_SECONDS = 90

async function open(f: File) {
  const m = await import('mediabunny')
  const input = new m.Input({ source: new m.BlobSource(f), formats: m.ALL_FORMATS })
  return { m, input }
}
export async function secondsOf(f: File): Promise<number> {
  const { input } = await open(f)
  try {
    return await input.computeDuration()
  } finally {
    input.dispose()
  }
}
/** The full picture at or before this moment. */
export async function cleanStart(f: File, at: number): Promise<number> {
  const { m, input } = await open(f)
  try {
    const key = await new m.EncodedPacketSink((await input.getPrimaryVideoTrack())!).getKeyPacket(at)
    return Math.max(0, key?.timestamp ?? 0)
  } finally {
    input.dispose()
  }
}
/** Eight small pictures, one after the other. */
export async function filmStrip(f: File, seconds: number, onPicture: (data: string) => void) {
  const { m, input } = await open(f)
  try {
    const sink = new m.CanvasSink((await input.getPrimaryVideoTrack())!, { height: 96 })
    for await (const c of sink.canvasesAtTimestamps(Array.from({ length: 8 }, (_, i) => (seconds * (i + 0.5)) / 8))) {
      if (!c) continue
      const still = document.createElement('canvas')
      still.width = c.canvas.width
      still.height = c.canvas.height
      still.getContext('2d')!.drawImage(c.canvas, 0, 0)
      onPicture(still.toDataURL('image/jpeg', 0.7))
    }
  } finally {
    input.dispose()
  }
}
