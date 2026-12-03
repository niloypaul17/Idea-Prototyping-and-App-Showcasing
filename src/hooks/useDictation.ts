// Voice typing with the browser's free built-in speech recognition (Chrome, Edge, Android,
// Safari). No key, no paid service. Bangla (bn-BD) or English (en-US).
import { useEffect, useRef, useState } from 'react'

type Result = { isFinal: boolean; 0: { transcript: string } }
type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: (e: { resultIndex: number; results: ArrayLike<Result> }) => void
  onend: () => void
  onerror: () => void
  start: () => void
  stop: () => void
}

const SpeechAPI =
  typeof window !== 'undefined'
    ? ((window as unknown as Record<string, unknown>).SpeechRecognition ??
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition)
    : undefined

export const canDictate = Boolean(SpeechAPI)

// onInterim: the words so far (live); onFinal: the finished sentence when the person stops.
export function useDictation({
  lang,
  onInterim,
  onFinal,
}: {
  lang: 'bn-BD' | 'en-US'
  onInterim: (text: string) => void
  onFinal: (text: string) => void
}) {
  const [listening, setListening] = useState(false)
  const rec = useRef<Recognition | null>(null)
  const handlers = useRef({ onInterim, onFinal })
  handlers.current = { onInterim, onFinal }

  useEffect(() => () => rec.current?.stop(), [])

  function toggle() {
    if (!SpeechAPI) return
    if (listening) {
      rec.current?.stop()
      return
    }
    let finalText = ''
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
      handlers.current.onInterim((finalText + interim).trim())
    }
    r.onend = () => {
      setListening(false)
      if (finalText.trim()) handlers.current.onFinal(finalText.trim())
    }
    r.onerror = () => setListening(false)
    rec.current = r
    setListening(true)
    r.start()
  }

  return { listening, toggle }
}
