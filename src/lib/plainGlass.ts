// Import this before any glass component of the kit. It switches the kit's light-bending engine (WebGL) off, so its buttons,
// tabs and search box use their own light CSS look. Measured on a normal laptop (24 Dec): with the engine Home ran at 33
// frames a second and "Create" froze for a second; without it 60, and nothing freezes.
import { getGlassEngine, setGlassTempo } from '@/components/liquid-glass/engine'

// the kit asks once whether it can draw, and keeps the answer: answer no
const real = HTMLCanvasElement.prototype.getContext
HTMLCanvasElement.prototype.getContext = () => null
try {
  getGlassEngine()
} finally {
  HTMLCanvasElement.prototype.getContext = real
}
setGlassTempo('quick')
