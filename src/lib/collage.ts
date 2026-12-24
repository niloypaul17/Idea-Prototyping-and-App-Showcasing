// Several photos on one story sheet: draws a layout from shapes.ts on a canvas. The same drawing is the preview in the
// editor and, bigger, the photo that is shared, so what you see is what people get.
import { MAX_IN_LAYOUT, boxOf, shapes, type LayoutId } from './shapes'
import { redraw } from './media'

/** x, y: where the photo sits in its shape, from -1 to 1; zoom from 1 (fills the shape) to 3 */
export type Cell = { picture: ImageBitmap; x: number; y: number; zoom: number }
export type Collage = { layout: LayoutId; cells: Cell[]; colour: string }
export const COLOURS = ['#fffaf0', '#08090b', '#0f5e58', '#f2b53a', '#e8583b']
const TALL = 16 / 9

/** photos small enough that six of them fit in a phone's memory */
export const cellsFrom = (files: File[]): Promise<Cell[]> =>
  Promise.all(files.slice(0, MAX_IN_LAYOUT).map(async (f) => ({ picture: await createImageBitmap(await redraw(f, 1, 1600)), x: 0, y: 0, zoom: 1 })))

const pathsOf = (c: Collage, w: number, h: number) =>
  shapes(c.layout, c.cells.length, TALL).map((s) => {
    const p = new Path2D()
    s.forEach(([x, y], i) => (i ? p.lineTo(x * w, y * h) : p.moveTo(x * w, y * h)))
    p.closePath()
    const b = boxOf(s)
    return { p, x: b.x * w, y: b.y * h, w: b.w * w, h: b.h * h }
  })

export function drawCollage(ctx: CanvasRenderingContext2D, c: Collage, chosen = -1) {
  const { width: W, height: H } = ctx.canvas
  ctx.fillStyle = c.colour
  ctx.fillRect(0, 0, W, H)
  ctx.lineJoin = 'round'
  pathsOf(c, W, H).forEach(({ p, x, y, w, h }, i) => {
    const { picture: pic, x: px, y: py, zoom } = c.cells[i]
    const scale = Math.max(w / pic.width, h / pic.height) * zoom
    const [dw, dh] = [pic.width * scale, pic.height * scale]
    ctx.save()
    ctx.clip(p)
    ctx.drawImage(pic, x - ((dw - w) / 2) * (1 - px), y - ((dh - h) / 2) * (1 - py), dw, dh)
    ctx.restore()
    ctx.strokeStyle = c.colour
    ctx.lineWidth = W * 0.018
    ctx.stroke(p)
    if (i === chosen) {
      ctx.strokeStyle = '#f2b53a'
      ctx.lineWidth = W * 0.007
      ctx.stroke(p)
    }
  })
}

/** which photo is under a point (0 to 1), counted from the top one down */
export function cellAt(ctx: CanvasRenderingContext2D, c: Collage, x: number, y: number) {
  const { width: w, height: h } = ctx.canvas
  return pathsOf(c, w, h).findLastIndex(({ p }) => ctx.isPointInPath(p, x * w, y * h))
}

export async function collageFile(c: Collage): Promise<File> {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1920
  drawCollage(canvas.getContext('2d', { alpha: false })!, c)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92))
  if (!blob) throw new Error('This phone could not join the photos. Try fewer photos.')
  return new File([blob], 'story.jpg', { type: 'image/jpeg' })
}

/** Move a photo inside its shape by a distance on the sheet (parts of its width and height). */
export function pan(c: Collage, i: number, dx: number, dy: number): Cell {
  const cell = c.cells[i]
  const b = boxOf(shapes(c.layout, c.cells.length, TALL)[i])
  const scale = Math.max(b.w / cell.picture.width, (b.h * TALL) / cell.picture.height) * cell.zoom
  const spare = [(cell.picture.width * scale - b.w) / 2, (cell.picture.height * scale) / TALL / 2 - b.h / 2]
  const move = (at: number, by: number, room: number) => (room < 0.001 ? 0 : Math.min(1, Math.max(-1, at + by / room)))
  return { ...cell, x: move(cell.x, dx, spare[0]), y: move(cell.y, dy, spare[1]) }
}
export const zoomTo = (c: Cell, zoom: number): Cell => ({ ...c, zoom: Math.min(3, Math.max(1, zoom)) })
