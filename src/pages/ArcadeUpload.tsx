// Upload or edit a community game. Files go to storage first (in my own folder), then submit_game checks everything
// on the server and sends it to the admins. Nothing new is public before that; an edit of a live game waits as a
// draft. ?part=version or ?part=look shows only that part (from "My games"). Fields that only a computer shows are
// not sent from a phone, and the server then keeps what was there.
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Plus, X } from 'lucide-react'
import { PostTo } from '../components/CommunityPick'
import { supabase, errorText } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { useMedia } from '../hooks/useMedia'
import { useFileUrls } from '../hooks/useFileUrls'
import { uploadTo } from '../lib/gameHubApi'
import {
  GENRES, LOOKS, MAX_LINKS, PLATFORMS, checkDownload, checkHtml, checkImage, lookOf, siteName, storagePath, trailerOk, withDraft,
  type FileCheck, type GameDraft, type GameExtra, type HubGame, type PlatformId,
} from '../lib/gameHub'
import { FileDrop } from '../components/FileDrop'
import { GameFace } from '../components/GameFace'
import { Button, Card, Field, Notice, PageHeader, Spinner, inputClass } from '../components/ui'
import { t as tr } from '../lib/i18n'

const IMAGES = 'image/jpeg,image/png,image/webp'
const NEW: HubGame = {
  id: '', circle_id: null, owner_id: '', title: '', tagline: '', description: '', genre: 'other', platforms: ['web'], tags: [], version: '1.0',
  theme: { bg: '#fafaf7', accent: '#0f6b4f' }, cover_path: null, shots: [], web_file: null, dl_file: null, dl_name: null, dl_size: null,
  external_url: null, links: [], extra: {}, look: {}, whats_new: '', scan_status: 'none', scan_note: '', status: 'pending', reject_reason: '',
  plays: 0, rating_sum: 0, rating_count: 0, created_at: '', updated_at: '',
}
const LOOK_NAMES = [
  { id: 'layout', label: 'Page layout' }, { id: 'font', label: 'Letters' }, { id: 'button', label: 'Buttons' }, { id: 'shots', label: 'Screenshots' },
] as const

export default function ArcadeUpload() {
  const { id } = useParams()
  const part = useSearchParams()[0].get('part')
  const { session, circle } = useSession()
  const me = session?.user.id ?? ''
  const navigate = useNavigate()
  const pc = useMedia('(min-width: 1024px)')
  const [old, setOld] = useState<HubGame | null>(null) // as saved, with a waiting edit on top
  const [draft, setDraft] = useState<GameDraft | null>(null)
  const [ready, setReady] = useState(!id)
  const [g, setG] = useState<HubGame>({ ...NEW, circle_id: circle?.id ?? null }) // what the form says now
  const [tags, setTags] = useState('')
  const [features, setFeatures] = useState('')
  const [cover, setCover] = useState<File[]>([])
  const [banner, setBanner] = useState<File[]>([])
  const [shots, setShots] = useState<File[]>([])
  const [html, setHtml] = useState<File[]>([])
  const [dl, setDl] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pics = { cover: useFileUrls(cover)[0], banner: useFileUrls(banner)[0], shots: useFileUrls(shots) }

  useEffect(() => {
    if (!id) return
    void (async () => {
      const [{ data }, { data: d }] = await Promise.all([
        supabase.from('hub_games').select('*').eq('id', id).maybeSingle(),
        supabase.from('hub_drafts').select('*').eq('game_id', id).maybeSingle(),
      ])
      if (data) {
        const saved = d ? withDraft(data as HubGame, d as GameDraft) : (data as HubGame)
        setOld(saved)
        setDraft(d as GameDraft | null)
        setG(part === 'version' && !d ? { ...saved, whats_new: '' } : saved)
        setTags(saved.tags.join(', '))
        setFeatures((saved.extra.features ?? []).join('\n'))
      }
      setReady(true)
    })()
  }, [id, part])

  const set = <K extends keyof HubGame>(k: K, v: HubGame[K]) => setG((x) => ({ ...x, [k]: v }))
  const more = (k: keyof GameExtra, v: string) => setG((x) => ({ ...x, extra: { ...x.extra, [k]: v } }))
  const wantsWeb = g.platforms.includes('web')
  const wantsDownload = g.platforms.some((p) => p !== 'web')
  const toggle = (p: PlatformId) => set('platforms', g.platforms.includes(p) ? g.platforms.filter((x) => x !== p) : [...g.platforms, p])
  const links = g.links.map((l) => l.trim()).filter(Boolean)
  const lines = features.split('\n').map((l) => l.trim()).filter(Boolean)
  const look = lookOf(g.look)

  function wrong(): string {
    const bad = (c: FileCheck) => (c.ok ? '' : tr(c.message))
    const files = [...[...cover, ...banner, ...shots].map(checkImage), ...html.map(checkHtml), ...dl.map(checkDownload)]
    return (
      files.map(bad).find(Boolean) ||
      (g.platforms.length === 0 ? tr('Pick at least one platform.') : '') ||
      (wantsWeb && !html.length && !g.web_file ? tr('A browser game needs its one .html file.') : '') ||
      (links.some((l) => !siteName(l)) ? tr('Each link must go to a site on the list (itch.io, Steam, GitHub, an app store...)') : '') ||
      (wantsDownload && !dl.length && !g.dl_file && !links.length ? tr('Add a download file (.zip or .apk) or a link to your game’s page.') : '') ||
      (g.extra.trailer && !trailerOk(g.extra.trailer) ? tr('The trailer must be a YouTube or Vimeo link') : '') ||
      (lines.length > 8 || lines.some((l) => l.length > 100) ? tr('Up to 8 features, one short line each') : '')
    )
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const problem = part === 'look' ? '' : wrong()
    setError(problem)
    if (problem) return
    setBusy(true)
    try {
      const saveLook = (game: string) => supabase.rpc('set_game_look', { p_id: game, p_theme: g.theme, p_look: look })
      if (part === 'look' && old) {
        const { error: err } = await saveLook(old.id)
        if (err) throw err
        return void navigate(`/games/g/${old.id}`, { replace: true })
      }
      const folder = (old?.web_file ?? old?.dl_file ?? old?.cover_path ?? '').split('/')[1] || crypto.randomUUID()
      const put = async (bucket: 'game-media' | 'game-files', name: string, file: File, type: string) => {
        const path = storagePath(me, folder, name)
        await uploadTo(bucket, path, file, type)
        return path
      }
      const picture = (what: string, f: File) => put('game-media', `${what}-${Date.now()}-${f.name}`, f, f.type)
      const coverPath = cover[0] ? await picture('cover', cover[0]) : g.cover_path
      const bannerPath = banner[0] ? await picture('banner', banner[0]) : g.extra.banner
      let shotPaths = g.shots
      if (shots.length) {
        shotPaths = []
        for (const [i, s] of shots.slice(0, 6).entries()) shotPaths.push(await picture(`shot${i}`, s))
      }
      const web = !wantsWeb ? null : html[0] ? await put('game-files', `game-${Date.now()}.html`, html[0], 'text/plain') : g.web_file
      const file = !wantsDownload ? null : dl[0] ? await put('game-files', `${Date.now()}-${dl[0].name}`, dl[0], 'application/octet-stream') : g.dl_file

      const { data, error: err } = await supabase.rpc('submit_game', {
        p_id: old?.id ?? null, p_title: g.title, p_tagline: g.tagline, p_description: g.description, p_genre: g.genre, p_platforms: g.platforms,
        p_tags: tags.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean).slice(0, 5), p_version: g.version, p_theme: g.theme,
        p_cover: coverPath, p_shots: shotPaths, p_web_file: web, p_dl_file: file,
        p_dl_name: !file ? null : dl[0] ? dl[0].name.slice(0, 100) : g.dl_name, p_dl_size: !file ? null : dl[0] ? dl[0].size : g.dl_size,
        p_external_url: links[0] ?? null, p_links: links, p_whats_new: old ? g.whats_new : null,
        p_extra: pc ? { ...g.extra, banner: bannerPath, features: lines } : null, // a phone does not show these: keep them
      })
      if (err) throw err
      const gameId = data as string
      if (pc) {
        const done = await saveLook(gameId)
        if (done.error) throw done.error
      }
      // which community it goes under (null = everyone)
      const tag = await supabase.rpc('set_game_community', { p_game: gameId, p_circle: g.circle_id || null })
      if (tag.error) throw tag.error
      // scan the download in the background (VirusTotal, when the owner has added its free key)
      if (file && dl[0]) void supabase.functions.invoke('game-scan', { body: { game_id: gameId } })
      navigate(`/games/g/${gameId}${old ? '?new=1' : ''}`, { replace: true })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  if (!ready) return <div className="page p-4 md:px-6"><Spinner shape="card" /></div>
  if (id && (!old || old.owner_id !== me))
    return (
      <div className="page pb-10">
        <PageHeader title={tr('Edit your game')} />
        <div className="px-4 md:px-6"><Notice tone="caution">{tr('Not your game')}</Notice></div>
      </div>
    )

  const heading = (s: string) => <h2 className="text-[17px] font-semibold text-ink-950">{s}</h2>
  const title = part === 'look' ? tr('Change look') : part === 'version' ? tr('New version') : id ? tr('Edit your game') : tr('Upload a game')
  const subtitle = part === 'look' ? tr('Colours and layout change at once, without a review.')
    : old?.status === 'approved' ? tr('People keep seeing the old page until an admin has checked the new one.')
    : tr('Free for everyone. An admin checks it before it goes live.')
  // the preview shows buttons for files that are picked but not uploaded yet
  const preview: HubGame = {
    ...g, links, look, tags: [], extra: { ...g.extra, features: lines },
    web_file: wantsWeb ? (html[0]?.name ?? g.web_file) : null, dl_file: wantsDownload ? (dl[0]?.name ?? g.dl_file) : null, dl_size: dl[0]?.size ?? g.dl_size,
  }

  return (
    <div className="page-wide pb-10 lg:max-w-[1440px]!">
      <PageHeader title={title} subtitle={subtitle} />
      <form onSubmit={submit} className="space-y-4 px-4 md:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-6 lg:gap-y-4 lg:space-y-0">
        <div className="min-w-0 space-y-4">
          {part !== 'look' && (
            <Notice tone="info">
              {tr('Only upload or link games you made or have permission to share. Browser games are one .html file with everything inside (pictures and sounds too). For other platforms, add a .zip or .apk, or link to your game\'s page on itch.io, Steam, Epic Games, GOG, Google Play, App Store, Microsoft Store, GitHub, GitLab, Game Jolt, Newgrounds, Google Drive, Dropbox or MediaFire. Harmful files mean a permanent ban.')}
            </Notice>
          )}
          {draft?.status === 'rejected' && part !== 'look' && <Notice tone="caution">{tr('The new version was not accepted{v1}. The old one stays online.', { v1: draft.reject_reason ? `: ${draft.reject_reason}` : '' })}</Notice>}

          {!part && (
            <Card className="space-y-3 p-4">
              {heading(tr('About the game'))}
              <Field label={tr('Title')}><input className={inputClass} required minLength={3} maxLength={80} value={g.title} onChange={(e) => set('title', e.target.value)} /></Field>
              <Field label={tr('One line about it')}><input className={inputClass} maxLength={120} value={g.tagline} onChange={(e) => set('tagline', e.target.value)} /></Field>
              <Field label={tr('Description')} hint={tr('Plain text. Links only to well-known sites.')}><textarea className={`${inputClass} h-auto py-3`} rows={6} maxLength={4000} value={g.description} onChange={(e) => set('description', e.target.value)} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={tr('Type')}>
                  <select className={inputClass} value={g.genre} onChange={(e) => set('genre', e.target.value)}>
                    {GENRES.map((x) => <option key={x} value={x}>{tr(x)}</option>)}
                  </select>
                </Field>
                <Field label={tr('Tags')} hint={tr('Up to 5, separated by commas')}><input className={inputClass} value={tags} onChange={(e) => setTags(e.target.value)} /></Field>
              </div>
              <PostTo value={g.circle_id ?? ''} onChange={(v) => set('circle_id', v || null)} />
            </Card>
          )}

          {part !== 'look' && (
            <Card className="space-y-3 p-4">
              {heading(tr('Where can people play it?'))}
              <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
                {PLATFORMS.map((p) => (
                  <label key={p.id} className="flex min-h-11 items-center gap-2 rounded-[10px] bg-ink-100/60 px-3 py-2 text-sm">
                    <input type="checkbox" checked={g.platforms.includes(p.id)} onChange={() => toggle(p.id)} /> {tr(p.label)}
                  </label>
                ))}
              </div>
              {wantsWeb && (
                <FileDrop kind="html" label={tr('Your browser game')} hint={tr('One .html file, up to 6 MB (put pictures and sounds inside it)')} accept=".html,.htm,text/html"
                  files={html} onChange={setHtml} existing={old?.web_file ? tr('game file') : undefined} />
              )}
              {wantsDownload && (
                <FileDrop kind="archive" label={tr('Your download')} hint={tr('.zip or .apk, up to 45 MB')} accept=".zip,.apk"
                  files={dl} onChange={setDl} existing={old?.dl_file ? (old.dl_name ?? tr('game file')) : undefined} />
              )}
              <div className="space-y-2">
                <p className="text-sm font-medium text-ink-700">{tr('Links to your game’s page')}</p>
                {(g.links.length ? g.links : ['']).map((l, i, all) => (
                  <div key={i}>
                    <div className="flex gap-2">
                      <input className={inputClass} type="url" maxLength={300} aria-label={tr('Link {n}', { n: i + 1 })} placeholder="https://" value={l} onChange={(e) => set('links', all.map((x, j) => (j === i ? e.target.value : x)))} />
                      {g.links.length > 0 && <button type="button" aria-label={tr('Remove link {n}', { n: i + 1 })} className="flex h-12 w-11 shrink-0 items-center justify-center text-ink-500" onClick={() => set('links', all.filter((_, j) => j !== i))}><X size={18} aria-hidden /></button>}
                    </div>
                    {l.trim() && <p className={`mt-1 text-xs ${siteName(l.trim()) ? 'text-ink-500' : 'text-urgent'}`}>{siteName(l.trim()) ? tr('Button: {site}', { site: siteName(l.trim())! }) : tr('This site is not on the list above.')}</p>}
                  </div>
                ))}
                {g.links.length > 0 && g.links.length < MAX_LINKS && (
                  <button type="button" className="btn-glass h-11 px-3.5 text-sm" onClick={() => set('links', [...g.links, ''])}><Plus size={17} aria-hidden /> {tr('Add another link')}</button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
                <Field label={tr('Version')}><input className={inputClass} maxLength={20} value={g.version} onChange={(e) => set('version', e.target.value)} /></Field>
                {old && <Field label={tr('What’s new')} hint={tr('What changed in this version. Leave it empty to show nothing.')}><textarea className={`${inputClass} h-auto py-3`} rows={3} maxLength={500} value={g.whats_new} onChange={(e) => set('whats_new', e.target.value)} /></Field>}
              </div>
            </Card>
          )}

          {!part && (
            <Card className="space-y-3 p-4">
              {heading(tr('Pictures and more'))}
              <FileDrop kind="image" label={tr('Cover picture')} hint={tr('A wide JPG, PNG or WebP, up to 2 MB. It\'s the banner on your page.')} accept={IMAGES}
                files={cover} onChange={setCover} existing={old?.cover_path ? tr('cover') : undefined} />
              <FileDrop kind="image" label={tr('Screenshots')} hint={tr('Up to 6 pictures, 2 MB each')} accept={IMAGES} multiple max={6}
                files={shots} onChange={setShots} existing={old?.shots.length ? tr('{n} screenshots', { n: old.shots.length }) : undefined} />
              {pc && (
                <>
                  <FileDrop kind="image" label={tr('Wide banner')} hint={tr('Optional. Three times as wide as high, up to 2 MB. It goes on top of the page.')} accept={IMAGES}
                    files={banner} onChange={setBanner} existing={g.extra.banner ? tr('banner') : undefined} />
                  {g.extra.banner && !banner.length && <button type="button" className="min-h-11 text-sm underline" onClick={() => more('banner', '')}>{tr('Remove the banner')}</button>}
                  <Field label={tr('Features')} hint={tr('Up to 8, one on each line')}><textarea className={`${inputClass} h-auto py-3`} rows={4} value={features} onChange={(e) => setFeatures(e.target.value)} /></Field>
                  <div className="grid gap-3 xl:grid-cols-2">
                    <Field label={tr('Controls')}><textarea className={`${inputClass} h-auto py-3`} rows={3} maxLength={600} value={g.extra.controls ?? ''} onChange={(e) => more('controls', e.target.value)} /></Field>
                    <Field label={tr('Credits')}><textarea className={`${inputClass} h-auto py-3`} rows={3} maxLength={600} value={g.extra.credits ?? ''} onChange={(e) => more('credits', e.target.value)} /></Field>
                  </div>
                  <Field label={tr('Trailer')} hint={tr('A YouTube or Vimeo link')}><input className={inputClass} type="url" maxLength={200} placeholder="https://" value={g.extra.trailer ?? ''} onChange={(e) => more('trailer', e.target.value.trim())} /></Field>
                </>
              )}
            </Card>
          )}

          {part !== 'version' && (
            <Card className="space-y-3 p-4">
              {heading(tr('Look of the page'))}
              <div className="grid grid-cols-2 gap-3">
                <Field label={tr('Page colour')}><input type="color" className="h-11 w-full" value={g.theme.bg ?? '#fafaf7'} onChange={(e) => set('theme', { ...g.theme, bg: e.target.value })} /></Field>
                <Field label={tr('Button colour')}><input type="color" className="h-11 w-full" value={g.theme.accent ?? '#0f6b4f'} onChange={(e) => set('theme', { ...g.theme, accent: e.target.value })} /></Field>
              </div>
              {pc && LOOK_NAMES.map(({ id: k, label }) => (
                <div key={k} role="group" aria-label={tr(label)}>
                  <p className="mb-1.5 text-sm font-medium text-ink-700">{tr(label)}</p>
                  <div className="flex flex-wrap gap-2">
                    {LOOKS[k].map((o) => (
                      <button key={o.id} type="button" aria-pressed={look[k] === o.id} onClick={() => set('look', { ...look, [k]: o.id })}
                        className={`h-11 rounded-[10px] px-4 text-sm font-medium ${look[k] === o.id ? 'bg-ink-900 text-paper' : 'glass-lite text-ink-700 hover:text-ink-950'}`}>{tr(o.label)}</button>
                    ))}
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>

        <section aria-label={tr('How your page will look')} className="min-w-0 lg:sticky lg:top-20 lg:row-span-2 lg:self-start">
          <p className="mb-1.5 text-sm font-medium text-ink-700">{tr('How your page will look')}</p>
          <div className="hairline max-h-[440px] overflow-y-auto rounded-[16px] lg:max-h-[calc(100dvh-132px)]">
            <div inert><GameFace g={preview} pics={pics} /></div>
          </div>
        </section>

        <div className="min-w-0 space-y-3">
          {error && <Notice tone="caution">{error}</Notice>}
          <div className="flex gap-3">
            <Button type="submit" busy={busy} className="flex-1">{part === 'look' ? tr('Save the look') : old ? tr('Save and send for review') : tr('Send for review')}</Button>
            <Link to={old ? `/games/g/${old.id}` : '/games'} className="flex h-12 items-center px-4 text-sm underline">{tr('Cancel')}</Link>
          </div>
        </div>
      </form>
    </div>
  )
}
