// Gets the liquid glass ready without freezing the page. Its engine needs a big graphics program; the first time a browser
// sees it, preparing it can take many seconds (9 s on a Windows laptop) and the page would hang all that time. So the same
// program is prepared here first, in the background; the browser keeps the result and the engine then starts at once.
// Not ready within WAIT: this visit uses the kit's own plain look (same buttons, no bending light), and the program goes
// on being prepared for the next visit. Call it before the first import of a glass component.
const WAIT = 600 // ms

let ready: Promise<void> | undefined

export function prepareGlass(): Promise<void> {
  return (ready ??= prepare().then(async (ok) => {
    const { getGlassEngine } = await import('@/components/liquid-glass/engine')
    if (ok) return void getGlassEngine()
    // the engine settles once, for the whole visit, whether it can draw: answer no here
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind === 'webgl2' ? null : (real as (...a: unknown[]) => unknown).call(this, kind, ...rest)
    } as typeof real
    try {
      getGlassEngine()
    } finally {
      HTMLCanvasElement.prototype.getContext = real
    }
  }))
}

async function prepare(): Promise<boolean> {
  // no graphics chip (drawn by the processor instead): never ready, plain look
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  const parallel = gl?.getExtension('KHR_parallel_shader_compile')
  if (!gl || !parallel) return false
  const { VERTEX, FRAGMENT } = await import('virtual:glass-program')
  const program = gl.createProgram()
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind)
    if (!shader) return false
    gl.shaderSource(shader, text)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  const done = () => gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR) as boolean // asks without waiting
  const until = performance.now() + WAIT
  while (!done() && performance.now() < until) await new Promise((r) => setTimeout(r, 30))
  if (done()) return gl.getProgramParameter(program, gl.LINK_STATUS) as boolean
  // keep it alive until it is finished, so the browser can remember it
  const later = setInterval(() => {
    if (!done()) return
    clearInterval(later)
    gl.getProgramParameter(program, gl.LINK_STATUS)
  }, 500)
  return false
}
