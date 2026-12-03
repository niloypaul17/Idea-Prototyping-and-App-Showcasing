// Voice typing with the browser's free built-in speech recognition (Chrome, Edge, Android,
// Safari). No key, no paid service. Bangla (bn-BD) or English (en-US).
// Problems are reported in plain words through onError (they used to fail silently).
import { useEffect, useRef, useState } from 'react'

type Result = { isFinal: boolean; 0: { transcript: string } }
type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: (e: { resultIndex: number; results: ArrayLike<Result> }) => void
  onend: () => void
  onerror: (e: { error: string }) => void
  start: () => void
  stop: () => void
}

const SpeechAPI =
  typeof window !== 'undefined'
    ? ((window as unknown as Record<string, unknown>).SpeechRecognition ??
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition)
    : undefined

export const canDictate = Boolean(SpeechAPI)

// What each browser error means, in words a person can act on
const PROBLEMS: Record<string, string> = {
  'not-allowed':
    'The microphone is blocked. Allow it for this site (the lock icon next to the address), then tap the mic again.',
  'service-not-allowed':
    'This browser does not allow voice typing here. Try Chrome or Edge, or type instead.',
  'audio-capture': 'No microphone found. Plug one in or type instead.',
  'no-speech': 'I didn’t hear anything. Tap the mic and speak.',
  network:
    'Voice typing needs the internet (the browser sends your voice to its own free speech service). Check the connection, or type instead.',
  'language-not-supported':
    'This browser can’t do voice typing in this language. Switch the language or type instead.',
}

// onInterim: the words so far (live); onFinal: the finished sentence when the person stops;
// onError: a plain-words explanation when it can't listen.
export function useDictation({
  lang,
  onInterim,
  onFinal,
  onError,
}: {
  lang: 'bn-BD' | 'en-US'
  onInterim: (text: string) => void
  onFinal: (text: string) => void
  onError: (message: string) => void
}) {
  const [listening, setListening] = useState(false)
  const rec = useRef<Recognition | null>(null)
  const handlers = useRef({ onInterim, onFinal, onError })
  handlers.current = { onInterim, onFinal, onError }

  useEffect(() => () => rec.current?.stop(), [])

  function toggle() {
    if (!SpeechAPI) return
    if (listening) {
      rec.current?.stop()
      return
    }
    let finalText = ''
    let lastHeard = '' // some phone browsers end without marking words "final": use these then
    let failed = false
    const r = new (SpeechAPI as new () => Recognition)()
    r.lang = lang
    r.interimResults = true
    r.continuous = false
    r.onresult = (e) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const piece = e.results[i][0].transcript
        if (e.results[i].isFinal) finalText += piece
        else interim += piece
      }
      lastHeard = (finalText + interim).trim()
      handlers.current.onInterim(lastHeard)
    }
    r.onend = () => {
      setListening(false)
      const said = finalText.trim() || lastHeard
      if (said) handlers.current.onFinal(said)
    }
    r.onerror = (e) => {
      setListening(false)
      if (e.error === 'aborted' || failed) return // stopped on purpose
      failed = true
      handlers.current.onError(
        PROBLEMS[e.error] ?? `Voice typing stopped (${e.error}). Try again or type.`,
      )
    }
    rec.current = r
    setListening(true)
    try {
      r.start()
    } catch {
      setListening(false)
      handlers.current.onError('Voice typing could not start. Try again or type.')
    }
  }

  return { listening, toggle }
}
