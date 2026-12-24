// Edit my profile passport: profile photo (saved at once), cover photo, bio, work or study, town and links. Nothing is saved until
// Haatmilao AI has checked the words and the cover (feed-scan, "profile").
import { useEffect, useState } from 'react'
import imageCompression from 'browser-image-compression'
import { ImagePlus, Plus, Trash2 } from 'lucide-react'
import { avatarUrl } from '../lib/avatars'
import { supabase } from '../lib/supabase'
import type { ProfileView } from '../lib/people'
import { Button, inputClass } from './ui'
import { PhotoPicker } from './PhotoPicker'
import type { Share } from './feed/SharePost'
import { Sheet } from './Sheet'
import { t } from '../lib/i18n'

// the middle 3:1 strip of the photo, small enough for the free storage
async function coverData(file: File): Promise<string> {
  const bmp = await createImageBitmap(file)
  const w = Math.min(bmp.width, bmp.height * 3)
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 400
  canvas.getContext('2d')!.drawImage(bmp, (bmp.width - w) / 2, (bmp.height - w / 3) / 2, w, w / 3, 0, 0, 1200, 400)
  bmp.close()
  const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not read the photo'))), 'image/jpeg', 0.9))
  const small = await imageCompression(new File([blob], 'cover.jpg', { type: 'image/jpeg' }), { maxSizeMB: 0.25, maxWidthOrHeight: 1200, fileType: 'image/jpeg', useWebWorker: false })
  const url = await imageCompression.getDataUrlFromFile(small)
  return url.slice(url.indexOf(',') + 1)
}

export function ProfileEdit({ p, onClose, onSaved }: { p: ProfileView; onClose: () => void; onSaved: (share?: Share) => void }) {
  const [bio, setBio] = useState(p.bio)
  const [work, setWork] = useState(p.work ?? '')
  const [town, setTown] = useState(p.town ?? '')
  const [links, setLinks] = useState(p.links ?? [])
  const [cover, setCover] = useState<string | null>(null) // null keep, '' remove, else new JPEG
  const [photo, setPhoto] = useState<File | null>(null) // the new profile photo, already saved
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [post, setPost] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const preview = cover ? `data:image/jpeg;base64,${cover}` : cover === '' ? null : avatarUrl(p.cover)
  useEffect(() => setError(''), [bio, work, town, links, cover])

  // what is new, in words for a post
  const news = [
    photo && t('I have a new profile photo.'),
    cover && t('I have a new cover photo.'),
    bio.trim() !== p.bio && bio.trim(),
    work.trim() !== (p.work ?? '') && work.trim() && t('Work or study: {work}', { work: work.trim() }),
    town.trim() !== (p.town ?? '') && town.trim() && t('I am in {town} now.', { town: town.trim() }),
    links.some((l) => l.url.trim() && !p.links?.some((o) => o.url === l.url)) && t('I added new links to my profile.'),
  ].filter(Boolean)
  const onlyPhoto = cover === null && bio === p.bio && work === (p.work ?? '') && town === (p.town ?? '') && JSON.stringify(links) === JSON.stringify(p.links ?? [])
  const done = () => onSaved(post && news.length ? { text: news.join('\n'), files: [photo, cover ? coverFile : null].filter((f) => f !== null) } : undefined)

  async function save() {
    if (onlyPhoto) return done() // the photo is saved already, so there is nothing to check
    setBusy(true)
    setError('')
    const profile = { bio, work, town, cover, links: links.filter((l) => l.label.trim() || l.url.trim()).map((l) => ({ label: l.label, url: /^https?:\/\//.test(l.url.trim()) ? l.url.trim().replace(/^http:/, 'https:') : `https://${l.url.trim()}` })) }
    const { error: e } = await supabase.functions.invoke('feed-scan', { body: { profile } })
    setBusy(false)
    if (!e) return done()
    const told = await (e as { context?: Response }).context?.json?.().catch(() => null)
    setError(told?.error ?? t('Could not save. Check your connection and try again.'))
  }

  return (
    <Sheet title={t('Edit profile')} onClose={onClose}>
      <div className="space-y-3">
        <PhotoPicker onPicked={setPhoto} />
        <div>
          <div className="aspect-[3/1] overflow-hidden rounded-[12px] bg-ink-100">{preview && <img src={preview} alt={t('Your cover')} className="size-full object-cover" />}</div>
          <div className="mt-2 flex gap-2">
            <label className="btn-glass h-11 flex-1 cursor-pointer gap-2 text-sm">
              <ImagePlus size={16} aria-hidden /> {t('Cover photo')}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void coverData(f).then((c) => (setCover(c), setCoverFile(f)), () => setError(t('That photo could not be read.'))) }} />
            </label>
            {preview && <button type="button" className="btn-glass h-11 px-3 text-sm" onClick={() => setCover('')}>{t('Remove')}</button>}
          </div>
        </div>
        <label className="block text-sm font-medium text-ink-700">{t('Bio')}<textarea className={`${inputClass} mt-1 h-20! py-2`} maxLength={280} value={bio} onChange={(e) => setBio(e.target.value)} placeholder={t('CSE, 3rd year. Usually at the library after 2')} /></label>
        <label className="block text-sm font-medium text-ink-700">{t('Work or study')}<input className={`${inputClass} mt-1`} maxLength={80} value={work} onChange={(e) => setWork(e.target.value)} placeholder={t('AIUB, CSE')} /></label>
        <label className="block text-sm font-medium text-ink-700">{t('Town or area')}<input className={`${inputClass} mt-1`} maxLength={60} value={town} onChange={(e) => setTown(e.target.value)} placeholder={t('Uttara, Dhaka')} /></label>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ink-700">{t('Social media and other links')}</legend>
          {links.map((l, i) => (
            <div key={i} className="flex gap-2">
              <input className={`${inputClass} w-28! shrink-0`} maxLength={30} value={l.label} onChange={(e) => setLinks(links.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)))} placeholder={t('Facebook')} aria-label={t('Link name')} />
              <input className={inputClass} maxLength={200} inputMode="url" value={l.url} onChange={(e) => setLinks(links.map((x, n) => (n === i ? { ...x, url: e.target.value } : x)))} placeholder={t('https://')} aria-label={t('Link address')} />
              <button type="button" aria-label={t('Remove this link')} className="grid size-12 shrink-0 place-items-center rounded-[12px] text-ink-700" onClick={() => setLinks(links.filter((_, n) => n !== i))}><Trash2 size={16} aria-hidden /></button>
            </div>
          ))}
          {links.length < 6 && <button type="button" className="btn-glass h-11 w-full gap-2 text-sm" onClick={() => setLinks([...links, { label: '', url: '' }])}><Plus size={16} aria-hidden /> {t('Add a link')}</button>}
        </fieldset>
        <p className="text-xs leading-5 text-ink-700">{t('Haatmilao AI checks this before it is saved. Do not put a phone number or home address here. Name and skills are changed in Settings.')}</p>
        {news.length > 0 && (
          <label className="glass-lite flex min-h-12 items-center gap-3 rounded-[12px] px-3 py-2">
            <input type="checkbox" checked={post} onChange={(e) => setPost(e.target.checked)} className="size-5 shrink-0 accent-[var(--color-accent-strong)]" />
            <span className="min-w-0">
              <span className="block text-[15px] font-medium text-ink-950">{t('Also post this update')}</span>
              <span className="block text-xs leading-5 text-ink-700">{t('After saving, the post opens so you can change it and choose who sees it.')}</span>
            </span>
          </label>
        )}
        {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
        <Button className="w-full" busy={busy} onClick={() => void save()}>{busy ? t('Checking…') : t('Save')}</Button>
      </div>
    </Sheet>
  )
}
