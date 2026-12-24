// Upload (or edit) a community game: details, platforms, your page colours, pictures, and the game itself.
// Files go to storage first (in my own folder), then submit_game checks everything on the server and sends the
// game to the admins for review. Nothing is public before that.
import { PostTo } from '../components/CommunityPick'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { supabase, errorText } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { uploadTo } from '../lib/gameHubApi'
import {
  GENRES,
  PLATFORMS,
  checkDownload,
  checkHtml,
  checkImage,
  pageTheme,
  storagePath,
  type FileCheck,
  type HubGame,
  type PlatformId,
} from '../lib/gameHub'
import { FileDrop } from '../components/FileDrop'
import { Button, Card, Field, Notice, PageHeader, Spinner, inputClass } from '../components/ui'
import { t as tr } from '../lib/i18n'

const ctype = (f: File, fallback: string) => f.type || fallback

export default function ArcadeUpload() {
  const { id } = useParams()
  const { session } = useSession()
  const me = session?.user.id ?? ''
  const navigate = useNavigate()
  const [old, setOld] = useState<HubGame | null>(null)
  const [ready, setReady] = useState(!id)
  const [title, setTitle] = useState('')
  const [tagline, setTagline] = useState('')
  const [description, setDescription] = useState('')
  const [genre, setGenre] = useState('other')
  const { circle } = useSession()
  const [communityId, setCommunityId] = useState(circle?.id ?? '')
  const [platforms, setPlatforms] = useState<PlatformId[]>(['web'])
  const [tags, setTags] = useState('')
  const [version, setVersion] = useState('1.0')
  const [bg, setBg] = useState('#fafaf7')
  const [accent, setAccent] = useState('#0f6b4f')
  const [external, setExternal] = useState('')
  const [cover, setCover] = useState<File | null>(null)
  const [shots, setShots] = useState<File[]>([])
  const [html, setHtml] = useState<File | null>(null)
  const [dl, setDl] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    void supabase.from('hub_games').select('*').eq('id', id).maybeSingle().then(({ data }) => {
      const g = data as HubGame | null
      if (g) {
        setOld(g)
        setTitle(g.title); setTagline(g.tagline); setDescription(g.description); setGenre(g.genre); setCommunityId(g.circle_id ?? '')
        setPlatforms(g.platforms); setTags(g.tags.join(', ')); setVersion(g.version)
        setBg(g.theme.bg ?? '#fafaf7'); setAccent(g.theme.accent ?? '#0f6b4f'); setExternal(g.external_url ?? '')
      }
      setReady(true)
    })
  }, [id])

  const wantsWeb = platforms.includes('web')
  const wantsDownload = platforms.some((p) => p !== 'web')
  const toggle = (p: PlatformId) => setPlatforms((a) => (a.includes(p) ? a.filter((x) => x !== p) : [...a, p]))
  const th = pageTheme({ bg, accent })

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const bad = (c: FileCheck | null) => (c && !c.ok ? c.message : '')
    const problem =
      bad(cover && checkImage(cover)) || shots.map((s) => bad(checkImage(s))).find(Boolean) ||
      bad(html && checkHtml(html)) || bad(dl && checkDownload(dl)) ||
      (platforms.length === 0 ? 'Pick at least one platform.' : '') ||
      (wantsWeb && !html && !old?.web_file ? 'A browser game needs its one .html file.' : '') ||
      (wantsDownload && !dl && !old?.dl_file && !external.trim() ? 'Add a download file (.zip or .apk) or a download link.' : '')
    if (problem) return setError(problem)

    setBusy(true)
    try {
      const folder = old ? (old.web_file ?? old.dl_file ?? old.cover_path ?? '').split('/')[1] || crypto.randomUUID() : crypto.randomUUID()
      let coverPath = old?.cover_path ?? null
      let shotPaths = old?.shots ?? []
      let webFile = wantsWeb ? (old?.web_file ?? null) : null
      let dlFile = wantsDownload ? (old?.dl_file ?? null) : null
      let dlName = old?.dl_name ?? null
      let dlSize = old?.dl_size ?? null
      if (cover) {
        coverPath = storagePath(me, folder, `cover-${Date.now()}-${cover.name}`)
        await uploadTo('game-media', coverPath, cover, ctype(cover, 'image/jpeg'))
      }
      if (shots.length) {
        shotPaths = []
        for (const [i, s] of shots.slice(0, 6).entries()) {
          const p = storagePath(me, folder, `shot${i}-${Date.now()}-${s.name}`)
          await uploadTo('game-media', p, s, ctype(s, 'image/jpeg'))
          shotPaths.push(p)
        }
      }
      if (html && wantsWeb) {
        webFile = storagePath(me, folder, `game-${Date.now()}.html`)
        await uploadTo('game-files', webFile, html, 'text/plain')
      }
      if (dl && wantsDownload) {
        dlFile = storagePath(me, folder, `${Date.now()}-${dl.name}`)
        await uploadTo('game-files', dlFile, dl, 'application/octet-stream')
        dlName = dl.name.slice(0, 100)
        dlSize = dl.size
      }
      const { data, error: e } = await supabase.rpc('submit_game', {
        p_id: old?.id ?? null, p_title: title, p_tagline: tagline, p_description: description, p_genre: genre,
        p_platforms: platforms, p_tags: tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 5),
        p_version: version, p_theme: { bg, accent }, p_cover: coverPath, p_shots: shotPaths,
        p_web_file: webFile, p_dl_file: dlFile, p_dl_name: dlName, p_dl_size: dlSize, p_external_url: external.trim() || null,
      })
      if (e) throw e
      const gameId = data as string
      // which community it goes under (null = everyone)
      const tag = await supabase.rpc('set_game_community', { p_game: gameId, p_circle: communityId || null })
      if (tag.error) throw tag.error
      // scan the download in the background (VirusTotal, when the owner has added its free key)
      if (dlFile && dl) void supabase.functions.invoke('game-scan', { body: { game_id: gameId } })
      navigate(`/games/g/${gameId}`)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page pb-10">
      <PageHeader title={id ? tr('Edit your game') : tr('Upload a game')} subtitle={tr('Free for everyone. An admin checks it before it goes live.')} />
      {!ready && <div className="px-4 md:px-6"><Spinner /></div>}
      <form onSubmit={submit} hidden={!ready} className="pc-cols space-y-4 px-4 md:px-6">
        <Notice tone="info">
          {tr('Only upload games you made. Browser games are one .html file and run in a locked sandbox. Downloads are .zip or .apk up to 45 MB, or a link to itch.io, GitHub or Google Drive. Viruses or hacking tools mean a permanent ban.')}
        </Notice>
        <Card className="space-y-3 p-4">
          <Field label={tr('Title')}><input className={inputClass} required minLength={3} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label={tr('One line about it')}><input className={inputClass} maxLength={120} value={tagline} onChange={(e) => setTagline(e.target.value)} /></Field>
          <Field label={tr('Description')} hint={tr('Plain text. Links only to well-known sites.')}><textarea className={inputClass} rows={6} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
          <PostTo value={communityId} onChange={setCommunityId} />
          <div className="grid grid-cols-2 gap-3">
            <Field label={tr('Type')}>
              <select className={inputClass} value={genre} onChange={(e) => setGenre(e.target.value)}>
                {GENRES.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </Field>
            <Field label={tr('Version')}><input className={inputClass} maxLength={20} value={version} onChange={(e) => setVersion(e.target.value)} /></Field>
          </div>
          <Field label={tr('Tags')} hint={tr('Up to 5, separated by commas')}><input className={inputClass} value={tags} onChange={(e) => setTags(e.target.value)} /></Field>
        </Card>

        <Card className="space-y-3 p-4">
          <p className="text-[15px] font-medium text-ink-950">{tr('Where can people play it?')}</p>
          <div className="grid grid-cols-2 gap-2">
            {PLATFORMS.map((p) => (
              <label key={p.id} className="flex items-center gap-2 rounded-[10px] bg-ink-100/60 px-3 py-2 text-sm">
                <input type="checkbox" checked={platforms.includes(p.id)} onChange={() => toggle(p.id)} /> {tr(p.label)}
              </label>
            ))}
          </div>
          {wantsWeb && (
            <FileDrop
              kind="html"
              label={tr('Your browser game')}
              hint={tr('One .html file, up to 6 MB (put pictures and sounds inside it)')}
              accept=".html,.htm,text/html"
              files={html ? [html] : []}
              onChange={(f) => setHtml(f[0] ?? null)}
              existing={old?.web_file ? 'game file' : undefined}
            />
          )}
          {wantsDownload && (
            <>
              <FileDrop
                kind="archive"
                label={tr('Your download')}
                hint={tr('.zip or .apk, up to 45 MB')}
                accept=".zip,.apk"
                files={dl ? [dl] : []}
                onChange={(f) => setDl(f[0] ?? null)}
                existing={old?.dl_name ?? (old?.dl_file ? 'download' : undefined)}
              />
              <Field label={tr('Or a download link')} hint={tr('itch.io, GitHub, Google Drive, an app store, Dropbox, MediaFire or Game Jolt')}>
                <input className={inputClass} type="url" placeholder={tr('https://')} value={external} onChange={(e) => setExternal(e.target.value)} />
              </Field>
            </>
          )}
        </Card>

        <Card className="space-y-3 p-4">
          <p className="text-[15px] font-medium text-ink-950">{tr('Your game page')}</p>
          <FileDrop
            kind="image"
            label={tr('Cover picture')}
            hint={tr('A wide JPG, PNG or WebP, up to 2 MB. It\'s the banner on your page.')}
            accept="image/jpeg,image/png,image/webp"
            files={cover ? [cover] : []}
            onChange={(f) => setCover(f[0] ?? null)}
            existing={old?.cover_path ? 'cover' : undefined}
          />
          <FileDrop
            kind="image"
            label={tr('Screenshots')}
            hint={tr('Up to 6 pictures, 2 MB each')}
            accept="image/jpeg,image/png,image/webp"
            multiple
            max={6}
            files={shots}
            onChange={setShots}
            existing={old?.shots.length ? `${old.shots.length} screenshots` : undefined}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field label={tr('Page colour')}><input type="color" className="h-11 w-full" value={bg} onChange={(e) => setBg(e.target.value)} /></Field>
            <Field label={tr('Button colour')}><input type="color" className="h-11 w-full" value={accent} onChange={(e) => setAccent(e.target.value)} /></Field>
          </div>
          <div className="rounded-[12px] p-4" style={{ background: th.bg, color: th.fg }}>
            <p className="font-bold">{title || tr('Your game')}</p>
            <p className="mb-3 text-sm opacity-80">{tagline || tr('How your page will look')}</p>
            <span className="inline-block rounded-[10px] px-4 py-2 text-sm font-semibold" style={{ background: th.accent, color: th.onAccent }}>{tr('Play')}</span>
          </div>
        </Card>

        {error && <Notice tone="caution">{error}</Notice>}
        <div className="flex gap-3">
          <Button type="submit" busy={busy} className="flex-1">{old ? tr('Save and send for review') : tr('Send for review')}</Button>
          <Link to="/games" className="flex h-11 items-center px-4 text-sm underline">{tr('Cancel')}</Link>
        </div>
      </form>
    </div>
  )
}
