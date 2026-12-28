// Choose which part of a photo is kept, before it becomes the profile photo (round outline) or the cover (wide outline).
// Drag with one finger, pinch with two; the slider and the arrow keys do the same. Gives back only the kept part.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { ZoomIn, ZoomOut } from 'lucide-react'
import { MAX_ZOOM, cropBox, moveCrop, type Crop } from '../lib/crop'
import { t } from '../lib/i18n'
import { Button } from './ui'

export const COVER_SHAPE = 2 // width by height, like the cover on the profile (ProfileBody.tsx)

export function CropPhoto({ file, round = false, onDone, onClose }: { file: File; round?: boolean; onDone: (photo: File) => void; onClose: () => void }) {
  const aspect = round ? 1 : COVER_SHAPE
  const box = useRef<HTMLDialogElement>(null), frame = useRef<HTMLDivElement>(null), img = useRef<HTMLImageElement>(null)
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [crop, setCrop] = useState<Crop>({ cx: 0.5, cy: 0.5, zoom: 1 })
  const [error, setError] = useState('')
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  useLayoutEffect(() => box.current?.showModal(), [])

  const move = (dx: number, dy: number, zoom: (z: number) => number = (z) => z) => size && setCrop((c) => moveCrop(size.w, size.h, aspect, c, dx, dy, zoom(c.zoom)))
  /** the middle of the fingers and how far apart they are */
  const hold = () => {
    const [a, b] = [...fingers.current.values()]
    return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) } : { ...a, apart: 0 }
  }
  function moved(e: PointerEvent) {
    if (!fingers.current.has(e.pointerId)) return
    const before = hold()
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const now = hold(), f = frame.current!.getBoundingClientRect()
    move((now.x - before.x) / f.width, (now.y - before.y) / f.height, (z) => (before.apart ? (z * now.apart) / before.apart : z))
  }
  const gone = (e: PointerEvent) => void fingers.current.delete(e.pointerId)

  function done() {
    const b = cropBox(size!.w, size!.h, aspect, crop)
    const canvas = document.createElement('canvas')
    canvas.width = round ? Math.min(1080, Math.round(b.w)) : 1500
    canvas.height = canvas.width / aspect
    canvas.getContext('2d')!.drawImage(img.current!, b.x, b.y, b.w, b.h, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((blob) => (blob ? onDone(new File([blob], 'photo.jpg', { type: 'image/jpeg' })) : setError(t('That photo could not be read.'))), 'image/jpeg', 0.92)
  }

  const b = size && cropBox(size.w, size.h, aspect, crop)
  return createPortal(
    <dialog ref={box} aria-label={round ? t('Choose your profile photo') : t('Choose your cover')} onClose={onClose} onKeyDown={(e) => e.stopPropagation()} className="m-0 h-dvh max-h-none w-full max-w-none bg-black p-0 text-white">
      <div className="mx-auto flex h-full max-w-[640px] flex-col gap-4 px-4 pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(16px+env(safe-area-inset-bottom))]">
        <p className="text-center text-sm leading-5">{t('Drag the photo, and pinch to make it bigger. People see what is inside the line.')}</p>
        <div
          role="group"
          tabIndex={0}
          aria-label={t('Photo. Use the arrow keys to move it')}
          className="grid min-h-0 flex-1 cursor-grab touch-none place-items-center overflow-hidden"
          onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }))}
          onPointerMove={moved}
          onPointerUp={gone}
          onPointerCancel={gone}
          onKeyDown={(e) => {
            const d = { ArrowLeft: [-0.04, 0], ArrowRight: [0.04, 0], ArrowUp: [0, -0.04], ArrowDown: [0, 0.04] }[e.key]
            if (d) (e.preventDefault(), move(d[0], d[1]))
          }}
        >
          <div ref={frame} data-crop className="relative" style={{ width: `min(100%, ${aspect * 60}dvh)`, aspectRatio: aspect }}>
            <img
              ref={img}
              src={url}
              alt=""
              draggable={false}
              onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              onError={() => setError(t('That photo could not be read.'))}
              className="absolute max-w-none select-none"
              style={b && size ? { width: `${(size.w / b.w) * 100}%`, height: `${(size.h / b.h) * 100}%`, left: `${(-b.x / b.w) * 100}%`, top: `${(-b.y / b.h) * 100}%` } : { opacity: 0 }}
            />
            {/* the outline; what lies outside it is dark */}
            <span aria-hidden className={`pointer-events-none absolute inset-0 border-2 border-white shadow-[0_0_0_100vmax_rgb(0_0_0/0.6)] ${round ? 'rounded-full' : 'rounded-t-2xl'}`} />
          </div>
        </div>
        {error && <p role="alert" className="text-center text-sm">{error}</p>}
        <label className="flex h-11 items-center gap-2">
          <ZoomOut size={18} aria-hidden />
          <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={crop.zoom} aria-label={t('Size of the photo')} onChange={(e) => { const z = Number(e.target.value); move(0, 0, () => z) }} className="h-11 min-w-0 flex-1 accent-white" />
          <ZoomIn size={18} aria-hidden />
        </label>
        <div className="flex gap-2">
          <button type="button" onClick={() => box.current?.close()} className="h-12 flex-1 rounded-xl bg-white/15 text-base font-medium">{t('Cancel')}</button>
          <Button className="flex-1" disabled={!size} onClick={done}>{t('Use this photo')}</Button>
        </div>
      </div>
    </dialog>,
    document.body,
  )
}
