// Original background music for the demo video, made in code from plain sine waves and noise.
// No samples, no recordings and no one else's melody, so there is nothing to license.
// Calm and warm: D major, 90 beats a minute, four chords (Dmaj7, Bm7, Gmaj7, A6) that repeat.
// Layers come in one by one: soft pad, then bass and a plucked pattern with an echo, then light drums.
// makeMusic(seconds) returns a 44.1 kHz stereo 16-bit WAV file as a Buffer.

const SR = 44100
const TAU = Math.PI * 2
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)

// the same "random" noise every time, so the music is identical on every run
function noiseMaker(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1
  }
}

export function makeMusic(seconds) {
  const len = Math.ceil(seconds * SR)
  const track = () => [new Float32Array(len), new Float32Array(len)]
  const pad = track()
  const pluck = track()
  const low = track() // bass and drums (not ducked)
  const beat = 60 / 90
  const bar = beat * 4
  const bars = Math.ceil(seconds / bar)
  const noise = noiseMaker(7)

  // add one sound to a track; pan -1 (left) .. 1 (right)
  function add([L, R], start, dur, fn, gain, pan = 0) {
    const s0 = Math.round(start * SR)
    const n = Math.round(dur * SR)
    const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4)
    const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4)
    for (let k = 0; k < n; k++) {
      const i = s0 + k
      if (i >= len) break
      const v = fn(k / SR)
      L[i] += v * gl
      R[i] += v * gr
    }
  }

  const chords = [
    { notes: [62, 66, 69, 73], bass: 38 }, // Dmaj7
    { notes: [62, 66, 69, 71], bass: 47 }, // Bm7
    { notes: [62, 66, 67, 71], bass: 43 }, // Gmaj7
    { notes: [61, 64, 66, 69], bass: 45 }, // A6
  ]
  const kicks = []

  for (let b = 0; b < bars; b++) {
    const t0 = b * bar
    const { notes, bass } = chords[b % 4]
    const last = b >= bars - 2

    // pad: slow swell, slightly detuned pair for warmth, overlaps the next bar
    notes.forEach((m, v) => {
      const f = hz(m)
      const dur = bar + 1.2
      add(
        pad,
        t0,
        dur,
        (t) => {
          const env = Math.min(1, t / 0.9) * Math.min(1, (dur - t) / 1.1)
          return env * (Math.sin(TAU * f * t) + 0.45 * Math.sin(TAU * f * 1.004 * t) + 0.12 * Math.sin(TAU * 2 * f * t))
        },
        0.032,
        (v - 1.5) * 0.35,
      )
    })

    // bass on beats 1 and 3
    if (b >= 1) {
      const f = hz(bass)
      for (const at of [0, 2]) {
        add(low, t0 + at * beat, 1.4, (t) => Math.min(1, t / 0.012) * Math.exp(-t * 1.9) * (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t)), 0.2)
      }
    }

    // plucked pattern: eighth notes over the chord, an octave up, left and right
    if (b >= 2 && !last) {
      const order = [0, 1, 2, 3, 2, 1, 2, 3]
      order.forEach((idx, k) => {
        const f = hz(notes[idx] + 12)
        add(
          pluck,
          t0 + k * (beat / 2),
          1.0,
          (t) => Math.min(1, t / 0.004) * Math.exp(-t * 5.5) * (Math.sin(TAU * f * t) + 0.25 * Math.exp(-t * 9) * Math.sin(TAU * 2 * f * t)),
          k % 4 === 0 ? 0.07 : 0.05,
          k % 2 ? 0.35 : -0.35,
        )
      })
    }

    // light drums: kick on 1 and 3, soft rim on 2 and 4, quiet hats between
    if (b >= 4 && b < bars - 2) {
      for (const at of [0, 2]) {
        const s = t0 + at * beat
        kicks.push(s)
        add(low, s, 0.45, (t) => Math.exp(-t * 9) * Math.sin(TAU * (45 * t + (70 / 30) * (1 - Math.exp(-30 * t)))), 0.34)
      }
      for (const at of [1, 3]) {
        add(low, t0 + at * beat, 0.25, (t) => Math.exp(-t * 28) * (0.7 * noise() + 0.5 * Math.sin(TAU * 185 * t)), 0.06, 0.1)
      }
      for (let k = 0; k < 8; k++) {
        if (k % 2 === 0) continue
        let prev = 0
        add(
          low,
          t0 + k * (beat / 2),
          0.08,
          (t) => {
            const n = noise()
            const hp = n - prev // crude high-pass: keeps only the hiss
            prev = n
            return Math.exp(-t * 70) * hp
          },
          0.035,
          0.25,
        )
      }
    }
  }

  // echo on the plucks (dotted eighth, bouncing left and right)
  const echo = beat * 0.75
  for (let r = 1; r <= 3; r++) {
    const shift = Math.round(echo * r * SR)
    const g = 0.32 ** r
    const [srcL, srcR] = [pluck[0].slice(), pluck[1].slice()]
    for (let i = len - 1; i >= shift; i--) {
      // odd repeats swap sides
      pluck[0][i] += g * (r % 2 ? srcR[i - shift] : srcL[i - shift])
      pluck[1][i] += g * (r % 2 ? srcL[i - shift] : srcR[i - shift])
    }
  }

  // mix: pad and plucks dip a little on each kick, so the beat breathes
  const out = Buffer.alloc(44 + len * 4)
  const mixL = new Float32Array(len)
  const mixR = new Float32Array(len)
  let ki = 0
  let peak = 0
  for (let i = 0; i < len; i++) {
    const t = i / SR
    while (ki + 1 < kicks.length && kicks[ki + 1] <= t) ki++
    const since = kicks.length && kicks[ki] <= t ? t - kicks[ki] : 99
    const duck = 1 - 0.3 * Math.exp(-since * 7)
    const fade = Math.min(1, t / 2) * Math.min(1, (seconds - t) / 3.5)
    mixL[i] = fade * (duck * (pad[0][i] + pluck[0][i]) + low[0][i])
    mixR[i] = fade * (duck * (pad[1][i] + pluck[1][i]) + low[1][i])
    peak = Math.max(peak, Math.abs(mixL[i]), Math.abs(mixR[i]))
  }
  const scale = 0.85 / (peak || 1)

  // WAV header (PCM, stereo, 16-bit)
  out.write('RIFF', 0)
  out.writeUInt32LE(36 + len * 4, 4)
  out.write('WAVE', 8)
  out.write('fmt ', 12)
  out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20)
  out.writeUInt16LE(2, 22)
  out.writeUInt32LE(SR, 24)
  out.writeUInt32LE(SR * 4, 28)
  out.writeUInt16LE(4, 32)
  out.writeUInt16LE(16, 34)
  out.write('data', 36)
  out.writeUInt32LE(len * 4, 40)
  for (let i = 0; i < len; i++) {
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, mixL[i] * scale)) * 32767), 44 + i * 4)
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, mixR[i] * scale)) * 32767), 46 + i * 4)
  }
  return out
}
