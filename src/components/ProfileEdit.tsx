// Edit my profile passport: cover photo, bio, work or study, town and links. Nothing is saved until
// Haatmilao AI has checked the words and the cover (feed-scan, "profile").
import { useEffect, useState } from 'react'
import imageCompression from 'browser-image-compression'
import { ImagePlus, Plus, Trash2 } from 'lucide-react'
import { avatarUrl } from '../lib/avatars'
import { supabase } from '../lib/supabase'
import type { ProfileView } from '../lib/people'
import { Button, inputClass } from './ui'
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

export function ProfileEdit({ p, onClose, onSaved }: { p: ProfileView; onClose: () => void; onSaved: () => void }) {
  const [bio, setBio] = useState(p.bio)
  const [work, setWork] = useState(p.work ?? '')
  const [town, setTown] = useState(p.town ?? '')
  const [links, setLinks] = useState(p.links ?? [])
  const [cover, setCover] = useState<string | null>(null) // null keep, '' remove, else new JPEG
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const preview = cover ? `data:image/jpeg;base64,${cover}` : cover === '' ? null : avatarUrl(p.cover)
  useEffect(() => setError(''), [bio, work, town, links, cover])

  async function save() {
    setBusy(true)
    setError('')
    const profile = { bio, work, town, cover, links: links.filter((l) => l.label.trim() || l.url.trim()).map((l) => ({ label: l.label, url: /^https?:\/\//.test(l.url.trim()) ? l.url.trim().replace(/^http:/, 'https:') : `https://${l.url.trim()}` })) }
    const { error: e } = await supabase.functions.invoke('feed-scan', { body: { profile } })
    setBusy(false)
    if (!e) return onSaved()
    const told = await (e as { context?: Response }).context?.json?.().catch(() => null)
    setError(told?.error ?? t('Could not save. Check your connection and try again.'))
  }

  return (
    <Sheet title={t('Edit profile')} onClose={onClose}>
      <div className="space-y-3">
        <div>
          <div className="aspect-[3/1] overflow-hidden rounded-[12px] bg-ink-100">{preview && <img src={preview} alt={t('Your cover')} className="size-full object-cover" />}</div>
          <div className="mt-2 flex gap-2">
            <label className="btn-glass h-11 flex-1 cursor-pointer gap-2 text-sm">
              <ImagePlus size={16} aria-hidden /> {t('Cover photo')}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void coverData(f).then(setCover, () => setError(t('That photo could not be read.'))) }} />
            </label>
            {preview && <button type="button" className="btn-glass h-11 px-3 text-sm" onClick={() => setCover('')}>{t('Remove')}</button>}
          </div>
        </div>
        <label className="block text-[13px] font-medium text-ink-700">{t('Bio')}<textarea className={`${inputClass} mt-1 h-20! py-2`} maxLength={280} value={bio} onChange={(e) => setBio(e.target.value)} placeholder={t('CSE, 3rd year. Usually at the library after 2')} /></label>
        <label className="block text-[13px] font-medium text-ink-700">{t('Work or study')}<input className={`${inputClass} mt-1`} maxLength={80} value={work} onChange={(e) => setWork(e.target.value)} placeholder={t('AIUB, CSE')} /></label>
        <label className="block text-[13px] font-medium text-ink-700">{t('Town or area')}<input className={`${inputClass} mt-1`} maxLength={60} value={town} onChange={(e) => setTown(e.target.value)} placeholder={t('Uttara, Dhaka')} /></label>
        <fieldset className="space-y-2">
          <legend className="text-[13px] font-medium text-ink-700">{t('Social media and other links')}</legend>
          {links.map((l, i) => (
            <div key={i} className="flex gap-2">
              <input className={`${inputClass} w-28! shrink-0`} maxLength={30} value={l.label} onChange={(e) => setLinks(links.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)))} placeholder={t('Facebook')} aria-label={t('Link name')} />
              <input className={inputClass} maxLength={200} inputMode="url" value={l.url} onChange={(e) => setLinks(links.map((x, n) => (n === i ? { ...x, url: e.target.value } : x)))} placeholder={t('https://')} aria-label={t('Link address')} />
              <button type="button" aria-label={t('Remove this link')} className="grid size-12 shrink-0 place-items-center rounded-[12px] text-ink-700" onClick={() => setLinks(links.filter((_, n) => n !== i))}><Trash2 size={16} aria-hidden /></button>
            </div>
          ))}
          {links.length < 6 && <button type="button" className="btn-glass h-11 w-full gap-2 text-sm" onClick={() => setLinks([...links, { label: '', url: '' }])}><Plus size={16} aria-hidden /> {t('Add a link')}</button>}
        </fieldset>
        <p className="text-xs leading-5 text-ink-700">{t('Haatmilao AI checks this before it is saved. Do not put a phone number or home address here. Name, photo and skills are changed in Settings.')}</p>
        {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
        <Button className="w-full" busy={busy} onClick={() => void save()}>{busy ? t('Checking…') : t('Save')}</Button>
      </div>
    </Sheet>
  )
}
