// Relay Chain safety pieces (phase 1b): describing the item, photo proof at a hand-over, and the
// theft report. The database enforces every rule (declare_relay_item, relay_handover_confirm,
// report_theft); these screens only collect the answers.
import { useEffect, useRef, useState } from 'react'
import { Camera, ShieldAlert } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { itemProblem, MAX_ITEM_VALUE } from '../lib/relayItem'
import { relayPhotoUrl, uploadRelayPhoto } from '../lib/relayPhoto'
import { Button, Card, Field, Notice, inputClass } from './ui'
import { QrScan } from './Qr'
import type { Post } from '../types'
import { locale, t } from '../lib/i18n'

// A phone camera or gallery picker that shows what was picked
function PhotoPick({ file, onFile, label }: { file: File | null; onFile: (f: File | null) => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!file) return setPreview('')
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  return (
    <div>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
      />
      {preview ? (
        <img src={preview} alt="" className="h-36 w-full rounded-[12px] object-cover" />
      ) : null}
      <Button type="button" kind="secondary" className="mt-2 w-full" onClick={() => ref.current?.click()}>
        <Camera size={16} strokeWidth={1.75} /> {file ? t('Take another photo') : label}
      </Button>
    </div>
  )
}

// The requester describes the item before the chain can be planned.
export function ItemForm({ post, onDone }: { post: Post; onDone: () => void }) {
  const [note, setNote] = useState('')
  const [value, setValue] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const problem = itemProblem(note, value === '' ? null : Number(value))

  async function save() {
    if (!file) return setError(t('Add a photo of the item.'))
    if (problem) return setError(problem)
    setBusy(true)
    setError('')
    try {
      const path = await uploadRelayPhoto(post.id, file)
      const { error: e } = await supabase.rpc('declare_relay_item', {
        p_post: post.id,
        p_note: note,
        p_value: Number(value),
        p_photo: path,
      })
      if (e) throw e
      onDone()
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }

  return (
    <Card className="space-y-3 p-4">
      <p className="text-[15px] font-medium text-ink-950">{t('What are you sending?')}</p>
      <Field label={t('The item')} hint={t('For example: a book and a notebook in a bag.')}>
        <input className={inputClass} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <Field label={t('About how much is it worth? (taka)')} hint={t('Up to {v1}.', { v1: MAX_ITEM_VALUE.toLocaleString(locale()) })}>
        <input
          className={inputClass}
          inputMode="numeric"
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 5))}
        />
      </Field>
      <PhotoPick file={file} onFile={setFile} label={t('Take a photo of the item')} />
      <p className="text-xs leading-4 text-ink-500">
        {t('No cash, phones, documents, medicine or jewellery. Haatmilao can\'t give stolen things back, so send only what you can afford to lose.')}
      </p>
      {error && <Notice tone="caution">{error}</Notice>}
      <Button className="w-full" busy={busy} onClick={() => void save()}>
        {t('Save the item')}
      </Button>
    </Card>
  )
}

// What is being carried (everyone in the relay sees it; photos are private to them).
export function ItemSummary({ post }: { post: Post }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    if (post.item_photo) void relayPhotoUrl(post.item_photo).then((u) => live && setUrl(u))
    return () => {
      live = false
    }
  }, [post.item_photo])
  if (!post.item_note) return null
  return (
    <div className="mt-3 flex items-center gap-3 rounded-[12px] bg-ink-100/60 p-2">
      {url && <img src={url} alt="" className="size-14 shrink-0 rounded-[10px] object-cover" />}
      <p className="min-w-0 text-sm leading-5 text-ink-700">
        <span className="font-medium text-ink-950">{post.item_note}</span>
        {post.item_value != null && t(' · about {item_value} taka', { item_value: post.item_value })}
      </p>
    </div>
  )
}

// The person receiving: scan the code, photograph the item, say if it is fine.
export function ReceiveWithProof({ post, onDone }: { post: Post; onDone: (frozen: boolean) => void }) {
  const [code, setCode] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function confirm(ok: boolean) {
    if (!file) return setError(t('Take a photo of the item first.'))
    setBusy(true)
    setError('')
    try {
      const path = await uploadRelayPhoto(post.id, file)
      const { data, error: e } = await supabase.rpc('relay_handover_confirm', {
        p_post: post.id,
        p_code: code,
        p_ok: ok,
        p_photo: path,
      })
      if (e) throw e
      onDone(data === 'frozen')
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }

  if (!code) return <QrScan busy={busy} onCode={(c) => setCode(c)} />
  return (
    <div className="space-y-3">
      <Notice tone="info">{t('Code accepted. Check the item against its photo, then take your own photo.')}</Notice>
      <PhotoPick file={file} onFile={setFile} label={t('Take a photo of the item')} />
      {error && <Notice tone="caution">{error}</Notice>}
      <Button className="w-full" busy={busy} onClick={() => void confirm(true)}>
        {t('The item is fine')}
      </Button>
      <Button kind="danger" className="w-full" busy={busy} onClick={() => void confirm(false)}>
        {t('Something is wrong')}
      </Button>
    </div>
  )
}

// Anyone in the relay can freeze it and tell the admins.
export function ReportTheft({ post, onDone }: { post: Post; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send() {
    setBusy(true)
    setError('')
    const { error: e } = await supabase.rpc('report_theft', { p_post: post.id, p_note: note })
    setBusy(false)
    if (e) return setError(errorText(e))
    setOpen(false)
    onDone()
  }

  if (!open)
    return (
      <Button kind="quiet" className="w-full" onClick={() => setOpen(true)}>
        <ShieldAlert size={16} strokeWidth={1.75} /> {t('Something is wrong with this relay')}
      </Button>
    )
  return (
    <Card className="space-y-3 p-4">
      <p className="text-[15px] font-medium text-ink-950">{t('Freeze this relay?')}</p>
      <p className="text-sm leading-5 text-ink-700">
        {t('Nobody is paid and no one can hand it over until the admins decide. The person holding the item loses their Trusted level while they look. Use it only if the item is missing or someone is not answering.')}
      </p>
      <Field label={t('What happened?')}>
        <textarea className={inputClass} rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {error && <Notice tone="caution">{error}</Notice>}
      <div className="grid grid-cols-2 gap-2">
        <Button kind="secondary" onClick={() => setOpen(false)}>
          {t('Not now')}
        </Button>
        <Button kind="danger" busy={busy} onClick={() => void send()}>
          {t('Freeze it')}
        </Button>
      </div>
    </Card>
  )
}
