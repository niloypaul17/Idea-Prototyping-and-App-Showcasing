// Which part of a photo is kept (CropPhoto.tsx). cx, cy: the middle of that part, from 0 to 1 of the photo; zoom: 1 is as much
// of the photo as the shape allows.
export type Crop = { cx: number; cy: number; zoom: number }
export const MAX_ZOOM = 4

/** The kept part in px of the photo. `aspect`: its width divided by its height. It never leaves the photo. */
export function cropBox(w: number, h: number, aspect: number, c: Crop) {
  const cw = Math.min(w, h * aspect) / c.zoom, ch = cw / aspect
  const keep = (middle: number, all: number, part: number) => Math.min(all - part, Math.max(0, middle * all - part / 2))
  return { x: keep(c.cx, w, cw), y: keep(c.cy, h, ch), w: cw, h: ch }
}

/** Moves the photo under the outline by parts of the outline (1 is its whole width or height) and sets the zoom. */
export function moveCrop(w: number, h: number, aspect: number, c: Crop, dx: number, dy: number, zoom = c.zoom): Crop {
  const z = Math.min(MAX_ZOOM, Math.max(1, zoom))
  const now = cropBox(w, h, aspect, { ...c, zoom: z })
  const b = cropBox(w, h, aspect, { cx: c.cx - (dx * now.w) / w, cy: c.cy - (dy * now.h) / h, zoom: z })
  return { cx: (b.x + b.w / 2) / w, cy: (b.y + b.h / 2) / h, zoom: z }
}
