// What a game's page looks like: pictures, title, buttons and texts, in the look its maker picked (lib/gameHub.ts
// LOOKS). Used by the page itself (ArcadeGame) and by the live preview of the upload form, so the two never differ.
// It follows the width of its own box, not of the window. Texts are plain text, never html.
import type { CSSProperties, ReactNode } from 'react'
import { Check, Download, ExternalLink, Play } from 'lucide-react'
import { mediaUrl } from '../lib/gameHubApi'
import { FONTS, formatSize, lookOf, pageTheme, platformLabel, siteName, trailerOk, type HubGame } from '../lib/gameHub'
import { t as tr } from '../lib/i18n'

export function GameFace({ g, pics = {}, onPlay, onDownload, corner, notice, middle, aside, children }: {
  g: HubGame
  /** pictures that are not uploaded yet (preview) */
  pics?: { cover?: string; banner?: string; shots?: string[] }
  onPlay?: () => void
  onDownload?: () => void
  corner?: ReactNode // on the top picture: the back button
  notice?: ReactNode // above the title
  middle?: ReactNode // under the buttons: scan result, the game itself, errors
  aside?: ReactNode
  children?: ReactNode // at the end: comments
}) {
  const t = pageTheme(g.theme)
  const look = lookOf(g.look)
  const x = g.extra ?? {}
  const cover = pics.cover || mediaUrl(g.cover_path)
  const wide = pics.banner || mediaUrl(x.banner ?? null)
  const side = look.layout === 'side'
  const poster = look.layout === 'poster'
  const top = side ? wide : wide || cover
  const shots = pics.shots?.length ? pics.shots : g.shots.map(mediaUrl)
  const downloadable = g.platforms.filter((p) => p !== 'web')

  const btn = 'inline-flex min-h-11 items-center gap-2 rounded-[10px] px-5 py-2 text-[15px] font-semibold disabled:opacity-50'
  const main: CSSProperties = {
    solid: { background: t.accent, color: t.onAccent, border: `1.5px solid ${t.accent}` },
    outline: { color: t.fg, border: `1.5px solid ${t.accent}` },
    soft: { background: `color-mix(in srgb, ${t.accent} 18%, ${t.bg})`, color: t.fg, border: '1.5px solid transparent' },
  }[look.button]

  const title = (
    <div className="min-w-0">
      <h1 className={`font-bold leading-tight break-words ${poster ? 'text-[30px] @3xl:text-[44px]' : 'text-[26px]'}`}>{g.title || tr('Your game')}</h1>
      {g.tagline && <p className="mt-1 break-words opacity-80">{g.tagline}</p>}
      <p className="mt-2 text-sm opacity-80">
        {downloadable.length > 0 && tr('A downloadable game for {v1}', { v1: downloadable.map(platformLabel).join(', ') })}
        {downloadable.length > 0 && g.platforms.includes('web') && ' · '}
        {g.platforms.includes('web') && tr('Play in your browser')}
      </p>
    </div>
  )
  const buttons = (
    <div className="flex flex-wrap items-center gap-2">
      {g.web_file && (
        <button type="button" className={btn} style={main} onClick={onPlay}>
          <Play size={18} aria-hidden /> {tr('Play in browser')}
        </button>
      )}
      {g.dl_file && (
        <button type="button" className={btn} style={main} disabled={g.scan_status === 'flagged'} onClick={onDownload}>
          <Download size={18} aria-hidden /> {tr('Download')} {g.dl_size ? `(${formatSize(g.dl_size)})` : ''}
        </button>
      )}
      {(g.links ?? []).map((l) => {
        const site = siteName(l)
        return site && (
          <a
            key={l}
            href={l}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className={btn}
            style={g.dl_file || g.web_file ? { color: t.fg, border: `1.5px solid ${t.accent}` } : main}
            onClick={(e) => !window.confirm(tr('You are leaving Haatmilao. Only download from people you trust. Continue?')) && e.preventDefault()}
          >
            <ExternalLink size={18} aria-hidden /> {site}
          </a>
        )
      })}
    </div>
  )
  const part = (heading: string, body: ReactNode) => (
    <section className="space-y-1.5">
      <h2 className="text-[17px] font-semibold">{heading}</h2>
      {body}
    </section>
  )
  const text = (s: string) => <p className="whitespace-pre-line break-words text-base leading-6">{s}</p>

  return (
    <div className="@container min-h-full pb-10" style={{ background: t.bg, color: t.fg, fontFamily: FONTS[look.font] }}>
      <div className="relative mx-auto max-w-[1200px] overflow-hidden">
        {top ? (
          <img src={top} alt="" className={`w-full object-cover ${poster ? 'h-[320px] @3xl:h-[440px]' : wide ? 'aspect-[3/1] max-h-[360px]' : 'max-h-[360px]'}`} />
        ) : (
          <div className={poster ? 'h-[320px]' : side ? 'h-16' : 'h-28'} style={{ background: t.accent }} />
        )}
        {poster && <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-black/0 px-4 pb-4 pt-20 text-white">{title}</div>}
        {corner}
      </div>

      <div className="mx-auto max-w-[1200px] space-y-4 px-4 pt-4">
        {notice}
        {side ? (
          <div className="grid items-center gap-4 @3xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] @3xl:gap-8">
            {cover ? <img src={cover} alt="" className="max-h-[420px] w-full rounded-[14px] object-cover" /> : <div className="aspect-[16/10] rounded-[14px]" style={{ background: t.accent }} />}
            <div className="space-y-4">{title}{buttons}</div>
          </div>
        ) : (
          <>{!poster && title}{buttons}</>
        )}
        {middle}

        <div className={`grid gap-5 ${aside ? '@3xl:grid-cols-[minmax(0,1fr)_260px]' : ''}`}>
          <div className="min-w-0 space-y-5">
            {g.description && text(tr(g.description))}
            {g.whats_new && part(tr('What’s new in {v1}', { v1: g.version }), text(g.whats_new))}
            {x.features && x.features.length > 0 && part(tr('Features'), (
              <ul className="grid gap-1.5 @3xl:grid-cols-2">
                {x.features.map((f, i) => <li key={i} className="flex gap-2 break-words"><Check size={18} className="mt-0.5 shrink-0" aria-hidden /> <span className="min-w-0">{f}</span></li>)}
              </ul>
            ))}
            {x.controls && part(tr('Controls'), text(x.controls))}
            {shots.length > 0 && (
              <div className={look.shots === 'row' ? 'flex snap-x gap-2 overflow-x-auto pb-1' : 'grid grid-cols-2 gap-2'} tabIndex={look.shots === 'row' ? 0 : undefined} role="group" aria-label={tr('Screenshots')}>
                {shots.map((s, i) => (
                  <img key={s} src={s} alt={tr('Screenshot')} loading="lazy" className={`rounded-[10px] object-cover ${look.shots === 'row' ? 'h-[200px] w-auto max-w-[85%] shrink-0 snap-start @3xl:h-[280px]' : look.shots === 'big' && i === 0 ? 'col-span-2 w-full' : 'aspect-[16/10] w-full'}`} style={look.shots === 'grid' || (look.shots === 'big' && i > 0) ? { objectFit: 'contain', background: 'rgba(127,127,127,0.14)' } : undefined} />
                ))}
              </div>
            )}
            {x.trailer && trailerOk(x.trailer) && (
              <a href={x.trailer} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center gap-2 font-semibold underline">
                <Play size={18} aria-hidden /> {tr('Watch the trailer')}
              </a>
            )}
            {x.credits && part(tr('Credits'), text(x.credits))}
          </div>
          {aside}
        </div>
        {children}
      </div>
    </div>
  )
}
