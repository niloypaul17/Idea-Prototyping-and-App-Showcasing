// The story sheet with several photos, while editing: tap a photo to choose it, drag to move it in its shape, pinch (or
// use the buttons in the editor) to make it bigger.
import { useEffect, useRef } from 'react'
import { cellAt, drawCollage, pan, zoomTo, type Cell, type Collage } from '../../lib/collage'
import { num, t } from '../../lib/i18n'

export function CollageStage({ value, chosen, onChoose, onCell, filter }: { value: Collage; chosen: number; onChoose: (i: number) => void; onCell: (i: number, c: Cell) => void; filter?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (ctx) drawCollage(ctx, value, chosen)
  }, [value, chosen])
  const spot = (e: React.PointerEvent) => {
    const b = canvas.current!.getBoundingClientRect()
    return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }
  }
  const apart = () => {
    const [a, b] = [...fingers.current.values()]
    return b ? Math.hypot(a.x - b.x, (a.y - b.y) * (16 / 9)) : 0
  }
  return (
    <canvas
      ref={canvas}
      width={720}
      height={1280}
      tabIndex={0}
      role="img"
      aria-label={t('{n} photos on one sheet. Tap a photo, then drag it or use the arrow keys', { n: num(value.cells.length) })}
      className="size-full touch-none"
      style={{ filter }}
      onPointerDown={(e) => {
        const p = spot(e)
        e.currentTarget.setPointerCapture(e.pointerId)
        fingers.current.set(e.pointerId, p)
        if (fingers.current.size === 1) onChoose(cellAt(canvas.current!.getContext('2d')!, value, p.x, p.y))
      }}
      onPointerMove={(e) => {
        const old = fingers.current.get(e.pointerId)
        if (!old || chosen < 0) return
        const before = apart()
        const p = spot(e)
        fingers.current.set(e.pointerId, p)
        if (before) onCell(chosen, zoomTo(value.cells[chosen], (value.cells[chosen].zoom * apart()) / before))
        else onCell(chosen, pan(value, chosen, p.x - old.x, p.y - old.y))
      }}
      onPointerUp={(e) => fingers.current.delete(e.pointerId)}
      onPointerCancel={(e) => fingers.current.delete(e.pointerId)}
      onKeyDown={(e) => {
        const d = { ArrowLeft: [-0.03, 0], ArrowRight: [0.03, 0], ArrowUp: [0, -0.03], ArrowDown: [0, 0.03] }[e.key]
        if (d && chosen >= 0) (e.preventDefault(), onCell(chosen, pan(value, chosen, d[0], d[1])))
      }}
    />
  )
}
