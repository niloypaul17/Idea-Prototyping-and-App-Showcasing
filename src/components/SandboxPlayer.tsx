// Runs a community browser game safely: inside a sandboxed frame (no access to Haatmilao's login or storage)
// on /play-frame.html, whose header blocks all network access. See public/play-frame.html and vercel.json.
import { useEffect, useRef, useState } from 'react'
import { Maximize2 } from 'lucide-react'
import { loadHtml } from '../lib/gameHubApi'
import { Notice, Spinner } from './ui'
import type { HubGame } from '../lib/gameHub'
import { t } from '../lib/i18n'

export function SandboxPlayer({ game }: { game: Pick<HubGame, 'web_file'> }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [html, setHtml] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    loadHtml(game)
      .then((h) => live && setHtml(h))
      .catch((e) => live && setError(e instanceof Error ? e.message : t('Could not load the game')))
    return () => {
      live = false
    }
  }, [game])

  // the frame page says "ready" and then gets the game text
  useEffect(() => {
    if (html === null) return
    const onMsg = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && e.data?.ready) frame.current?.contentWindow?.postMessage({ html }, '*')
    }
    addEventListener('message', onMsg)
    return () => removeEventListener('message', onMsg)
  }, [html])

  if (error) return <Notice tone="caution">{error}</Notice>
  if (html === null) return <Spinner label={t('Loading the game')} />
  return (
    <div className="space-y-2">
      <iframe
        ref={frame}
        src="/play-frame.html"
        title={t('Game')}
        sandbox="allow-scripts allow-pointer-lock allow-fullscreen"
        allow="fullscreen; gamepad"
        className="aspect-[16/10] w-full rounded-[12px] border-0 bg-black"
      />
      <div className="flex items-center justify-between gap-3 text-xs opacity-80">
        <span>{t('Runs in a locked sandbox with no internet. Never type a password into a game.')}</span>
        <button type="button" className="flex shrink-0 items-center gap-1 underline" onClick={() => void frame.current?.requestFullscreen?.()}>
          <Maximize2 size={14} aria-hidden /> {t('Full screen')}
        </button>
      </div>
    </div>
  )
}
