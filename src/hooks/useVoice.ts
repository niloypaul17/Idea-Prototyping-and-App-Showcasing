// Voice typing for Haatmilao AI. Speak Bangla, English or Banglish, all mixed; no language switch.
// 1. Tap the mic: it records your voice (MediaRecorder, works on Android, iPhone and laptops).
// 2. It stops by itself when you pause (or tap again); it never runs past 30 seconds.
// 3. The clip goes to our voice-to-text Edge Function (Gemini, free tier) and the words come back.
// While listening, `level` (0 to 1) says how loud you are, for the moving waves.
// When to stop is decided in src/lib/voice.ts (unit-tested).
import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { listenStep, pickMime, startListen, type ListenState } from '../lib/voice'

export type VoiceStatus = 'idle' | 'listening' | 'working'

export const canRecord =
  typeof window !== 'undefined' &&
  Boolean(navigator.mediaDevices?.getUserMedia) &&
  typeof window.MediaRecorder !== 'undefined'

// What went wrong, in words a person can act on
function problem(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'The microphone is blocked. Allow it for this site (the lock icon next to the address), then tap the mic again.'
  if (name === 'NotFoundError') return 'No microphone found. Plug one in or type instead.'
  if (name === 'NotReadableError')
    return 'Another app is using the microphone. Close it and tap the mic again.'
  return 'Voice typing could not start. Please type instead.'
}

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })

export function useVoice({
  onText,
  onError,
}: {
  onText: (text: string) => void
  onError: (message: string) => void
}) {
  const [status, setStatus] = useState<VoiceStatus>('idle')
  const [level, setLevel] = useState(0)
  const live = useRef<{
    stream: MediaStream
    recorder: MediaRecorder
    ctx: AudioContext
    timer: number
    listen: ListenState
    cancelled: boolean
  } | null>(null)
  // keep the latest callbacks without restarting anything
  const cb = useRef({ onText, onError })
  cb.current = { onText, onError }

  // release the mic and the audio meter
  function release() {
    const l = live.current
    if (!l) return
    window.clearInterval(l.timer)
    l.stream.getTracks().forEach((t) => t.stop())
    void l.ctx.close().catch(() => {})
    setLevel(0)
  }

  async function start() {
    if (status !== 'idle') return
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
    } catch (e) {
      return cb.current.onError(problem(e))
    }
    const mime = pickMime((m) => MediaRecorder.isTypeSupported(m))
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)

    // loudness meter: drives the waves and notices when you stop speaking
    const ctx = new AudioContext()
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    ctx.createMediaStreamSource(stream).connect(analyser)
    const samples = new Float32Array(analyser.fftSize)

    const l = {
      stream,
      recorder,
      ctx,
      timer: 0,
      listen: startListen(performance.now()),
      cancelled: false,
    }
    live.current = l
    l.timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(samples)
      let sum = 0
      for (const v of samples) sum += v * v
      const rms = Math.sqrt(sum / samples.length)
      setLevel(Math.min(1, rms * 8))
      const step = listenStep(l.listen, rms, performance.now())
      l.listen = step.state
      if (step.stop) window.clearInterval(l.timer) // decided: check no more
      if (step.stop === 'silent') {
        l.cancelled = true
        cb.current.onError('I didn’t hear anything. Tap the mic and speak.')
      }
      if (step.stop) stop()
    }, 100)

    recorder.onstop = async () => {
      release()
      live.current = null
      if (l.cancelled || !chunks.length) return setStatus('idle')
      setStatus('working')
      try {
        const blob = new Blob(chunks, { type: recorder.mimeType || mime || 'audio/webm' })
        const audio = await toBase64(blob)
        const { data, error } = await supabase.functions.invoke('voice-to-text', {
          body: { audio, mime: blob.type },
        })
        if (error) {
          // the function's own message ("too long", "busy"...) when there is one
          const msg = await (error as { context?: Response }).context
            ?.json()
            .then((b: { error?: string }) => b.error)
            .catch(() => '')
          throw new Error(msg || 'Voice typing needs the internet. Check the connection.')
        }
        const text = String(data?.text ?? '').trim()
        if (text) cb.current.onText(text)
        else cb.current.onError('I couldn’t make out any words. Try again a little closer.')
      } catch (e) {
        cb.current.onError(e instanceof Error ? e.message : 'Voice typing failed. Please type.')
      }
      setStatus('idle')
    }

    recorder.start(250)
    void ctx.resume() // iPhone starts the meter paused
    setStatus('listening')
  }

  // finish now: what was said so far is turned into words
  function stop() {
    const l = live.current
    if (l && l.recorder.state !== 'inactive') l.recorder.stop()
  }

  // throw the recording away (closing the panel)
  function cancel() {
    const l = live.current
    if (!l) return
    l.cancelled = true
    stop()
  }

  // never leave the mic on when the component goes away
  useEffect(
    () => () => {
      const l = live.current
      if (!l) return
      l.cancelled = true
      if (l.recorder.state !== 'inactive') l.recorder.stop()
      window.clearInterval(l.timer)
      l.stream.getTracks().forEach((t) => t.stop())
    },
    [],
  )

  return {
    status,
    level,
    toggle: () => (status === 'listening' ? stop() : status === 'idle' ? void start() : undefined),
    cancel,
  }
}
