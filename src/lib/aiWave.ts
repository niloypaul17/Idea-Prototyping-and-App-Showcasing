// The light that opens Haatmilao AI, modelled on what two iPhones show when they touch (AirDrop): light gathers at the
// bottom edge, a dome of it swells up, dissolves into a clear bubble, and its front bends the page as it passes.
//
// The page is really bent: capture() takes a picture of it (dom-snapshot.ts) and a WebGL shader draws that picture
// again, moved, blurred and lit. Where nothing happens the shader draws nothing, so the real page shows there. If the
// phone cannot do it (no WebGL2, no picture), capture() gives null and the chat simply opens without the scene.
import { drawDom } from '../components/liquid-glass/dom-snapshot'

/** How long the scene runs, in seconds. The recording takes about 2.2. */
const LENGTH = 1.35

const VERTEX = `#version 300 es
in vec2 at;
void main() { gl_Position = vec4(at, 0., 1.); }`

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D page;
uniform vec2 size;   // the canvas in CSS px
uniform float unit;  // the length everything is measured in: the width of a phone
uniform float ratio; // canvas pixels per CSS px
uniform float t;     // seconds since the start
out vec4 color;

float ease(float a, float b, float x) { return smoothstep(a, b, x); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

// the page at p, blurred: smaller copies of the picture (its mipmaps), taken around the point so no blocks show
vec3 look(vec2 p, float blur) {
  vec2 uv = vec2(p.x / size.x + .5, 1. - p.y / size.y);
  if (blur < .4) return textureLod(page, uv, 0.).rgb;
  vec2 r = blur * .75 / size;
  float lod = log2(max(blur * ratio, 1.)) - .3;
  return .28 * textureLod(page, uv, lod).rgb + .18 * (textureLod(page, uv + vec2(r.x, r.y * .4), lod).rgb + textureLod(page, uv + vec2(-r.x, -r.y * .4), lod).rgb
    + textureLod(page, uv + vec2(-r.x * .4, r.y), lod).rgb + textureLod(page, uv + vec2(r.x * .4, -r.y), lod).rgb);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x / ratio - size.x * .5, gl_FragCoord.y / ratio); // from the middle of the bottom edge

  // the front of the light, as a height above the edge: a swell that slows down, then it runs on
  float swell = 1. - pow(1. - clamp((t - .26) / .4, 0., 1.), 3.);
  float run = clamp((t - .5) / (${LENGTH} - .5), 0., 1.);
  float front = unit * (.4 * swell + .92 * run * (1.6 - .6 * run));
  // the circle's middle sinks below the edge as it grows, so the dome gets flatter; a slow wobble keeps it alive
  float sink = front * (.12 + .75 * run);
  vec2 from = p + vec2(0., sink);
  float turn = atan(from.x, from.y);
  float d = length(from) - sink + unit * .007 * sin(turn * 2. + t * 7.) * (swell - run);
  vec2 away = normalize(from);
  float q = (d - front) / unit; // below 0 inside the light, above 0 ahead of it
  float near = max(length(p * vec2(.8, 1.)), 1.) / unit;

  float gather = ease(0., .3, t) * (1. - ease(.42, .8, t));
  float started = ease(.26, .36, t);
  float fading = 1. - ease(.72, ${LENGTH}, t);

  // how far the page is pushed: squeezed ahead of the front, stretched behind it
  float push = (q > 0. ? exp(-q * q / .03) : exp(-q * q / .11)) * .12 * unit * started * (1. - ease(.62, ${LENGTH}, t));
  float pull = gather * .03 * unit * exp(-near * near / .16); // while it gathers, the edge draws the page in a little
  float soft = exp(-near * near / .3);
  float blur = 9. * gather * soft + 7. * started * fading * exp(-q * q / .012);
  float split = .07 * push + 1.5 * gather * soft; // colours bend by different amounts, like in glass
  vec2 to = p - away * (push - pull);
  vec3 c = vec3(look(to + away * split, blur).r, look(to, blur).g, look(to - away * split, blur).b);
  vec3 plain = c;

  // the light needs dark around it, and warms what it falls on
  float shade = gather * exp(-near * near / .55);
  float ahead = started * fading * exp(-max(q, 0.) / .22) * step(0., q);
  c *= 1. - .5 * max(shade * .8, ahead * (1. - run));
  float hue = near * 7. - t * 6. + turn;
  c += shade * (1. - started * .6) * vec3(.16, .07, .035) * (1. + .6 * vec3(sin(hue), sin(hue + 2.1), sin(hue + 4.2)));

  // gathering: white light on the edge itself, wider than high
  float glow = gather * (1. - .5 * started) * exp(-length(p * vec2(.42, 1.)) / (unit * (.07 + .05 * sin(t * 5.))));
  vec3 light = vec3(1., .95, .9) * glow * 1.25;

  // the dome: nearly white; at its rim red reaches farthest and blue least, which makes the gold by itself
  float body = started * (1. - ease(.5, .82, t));
  float inside = 1. - smoothstep(-.05, -.006, q);
  vec3 milk = mix(vec3(1., .955, .945), vec3(.985, .87, .925), clamp(1. + q * 2.6, 0., 1.));
  vec3 rim = exp(-max(vec3(q), 0.) / vec3(.055, .024, .009)) * vec3(1., .94, .9);
  c = 1. - (1. - clamp(c, 0., 1.)) * (1. - body * rim);
  c = mix(c, milk, body * inside);

  // the bubble that is left: a pink haze that clears from the edge up, and a front that shines
  float haze = started * ease(.46, .66, t) * (1. - ease(.7, ${LENGTH} - .06, t)) * (1. - smoothstep(-.06, .01, q));
  c = mix(c, c * .62 + mix(vec3(.4, .3, .37), vec3(.3, .31, .43), clamp(1. + q * 2., 0., 1.)), haze * .85);
  vec3 line = exp(-pow((vec3(q) - vec3(.012, 0., -.014)) / vec3(.026, .022, .03), vec3(2.)));
  float sweep = .55 + .45 * sin(turn * 2.6 + t * 4.);
  light += started * ease(.44, .6, t) * fading * fading * (line * vec3(.8, .78, .95) * sweep + vec3(.12, .16, .34) * exp(-q * q / .02));

  c = 1. - (1. - clamp(c, 0., 1.)) * (1. - clamp(light, 0., 1.));
  c += (hash(gl_FragCoord.xy + t) - .5) / 128.; // a little noise, so soft light has no steps

  // only where something happens; the rest stays the real page
  float used = max(max(abs(push - pull) / 1.5, blur / 1.5), 12. * max(length(light), length(c - plain)));
  float cover = smoothstep(.15, 1., used) * (1. - ease(size.y * .86, size.y, p.y)) * (1. - ease(${LENGTH} - .12, ${LENGTH}, t));
  c = clamp(c, 0., 1.);
  // holes in the picture (maps, videos): the real one shows, with only the light on it
  float there = textureLod(page, vec2(to.x / size.x + .5, 1. - to.y / size.y), 1.).a;
  color = vec4(c * cover, cover * mix(max(c.r, max(c.g, c.b)), 1., there));
}`

type Gl = { canvas: HTMLCanvasElement; gl: WebGL2RenderingContext; set: (name: string) => WebGLUniformLocation | null }
let ready: Gl | null | undefined

/** One canvas for the whole visit. */
function prepare(): Gl | null {
  if (ready !== undefined) return ready
  ready = null
  const canvas = document.createElement('canvas')
  canvas.className = 'ai-wave'
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const at = gl.getAttribLocation(program, 'at')
  gl.enableVertexAttribArray(at)
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  // the phone may take the graphics chip back: the next opening builds it again
  canvas.addEventListener('webglcontextlost', () => (ready = undefined), { once: true })
  return (ready = { canvas, gl, set: (name) => gl.getUniformLocation(program, name) })
}

/** Pictures the page as it is now. What it returns plays the scene inside `host`; null: this browser cannot. */
export function capture(): ((host: HTMLElement) => void) | null {
  const made = prepare()
  if (!made) return null
  const { canvas, gl, set } = made
  const width = document.documentElement.clientWidth
  const unit = Math.min(width, 620)
  const height = Math.min(innerHeight, Math.round(unit * 1.45))
  const ratio = Math.min(devicePixelRatio, width > 800 ? 1 : 1.5) // it is all soft and moving: more pixels would only cost frames
  const top = innerHeight - height
  const picture = document.createElement('canvas')
  picture.width = canvas.width = Math.round(width * ratio)
  picture.height = canvas.height = Math.round(height * ratio)
  const ctx = picture.getContext('2d')!
  const ground = getComputedStyle(document.body).backgroundColor
  // icons and photos may come a moment after the first picture: then it is made again, twice at most, while the light
  // is still gathering
  let again = 0
  let waiting = 0
  const onStale = () => {
    if (waiting || again === 2) return
    again++
    waiting = window.setTimeout(() => ((waiting = 0), canvas.isConnected && snap()), 40)
  }
  const snap = () => {
    const view = { origin: { left: 0, top }, region: { left: 0, top, right: width, bottom: innerHeight }, onStale }
    // the painted background first: it is a fixed layer, and drawDom puts those over the rest
    const behind = document.querySelector('.backdrop')
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.fillStyle = ground
    ctx.fillRect(0, 0, width, height)
    try {
      if (behind) drawDom(ctx, behind, view)
      drawDom(ctx, document.body, { ...view, skip: (el) => el === behind || el.classList.contains('ai-stage') })
      // what drawDom cannot picture stays a hole
      for (const el of document.querySelectorAll('.leaflet-container, .maplibregl-map, iframe, video')) {
        const box = el.getBoundingClientRect()
        ctx.clearRect(box.left, box.top - top, box.width, box.height)
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
      gl.generateMipmap(gl.TEXTURE_2D)
      return true
    } catch {
      return false
    }
  }
  if (!snap()) return null
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.uniform2f(set('size'), width, height)
  gl.uniform1f(set('unit'), unit)
  gl.uniform1f(set('ratio'), ratio)
  canvas.style.height = `${height}px`
  const time = set('t')
  return (host) => {
    host.append(canvas)
    let start = 0
    requestAnimationFrame(function draw(now) {
      start ||= now
      const t = (now - start) / 1000
      if (t >= LENGTH || !canvas.isConnected) return canvas.remove()
      gl.uniform1f(time, t)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      requestAnimationFrame(draw)
    })
  }
}

/** Does everything once unseen while the phone is idle (shader, icons), so the first opening does not stumble. */
export function warm() {
  if (!capture() || !ready) return
  ready.gl.uniform1f(ready.set('t'), 0.6)
  ready.gl.drawArrays(ready.gl.TRIANGLES, 0, 3)
}
