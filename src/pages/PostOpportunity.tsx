// Post a job, an internship, tuition or a room to let. Free. The database rules make sure members can only post
// real listings under their own name (never "Demo" or "Featured"). Rooms can have up to 6 photos.
import { DateBoxes } from '../components/DateBoxes'
import { useSession } from '../hooks/useSession'
import { PostTo } from '../components/CommunityPick'
import { useEffect, useState, type FormEvent } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { addPhotos } from '../lib/listingPhotos'
import { Link, useNavigate } from 'react-router'
import { supabase, errorText } from '../lib/supabase'
import { keyFor, once } from '../lib/once'
import {
  FIELDS,
  FOR_WHOM,
  KINDS,
  MAX_PHOTOS,
  SIDES,
  WORK_MODES,
  type Field as FieldId,
  type Listing,
  type ForWhom,
  type ListingKind,
  type Side,
  type WorkMode,
} from '../lib/opportunities'
import { NEW_TUITION, TuitionFields, TuitionSafety } from '../components/TuitionFields'
import { Button, Card, Field, Notice, PageHeader, inputClass } from '../components/ui'
import { t } from '../lib/i18n'

export default function PostOpportunity() {
  const navigate = useNavigate()
  // ?kind=to_let or tuition (the Post button of that page) starts there
  const [kind, setKind] = useState<ListingKind>(() => {
    const asked = new URLSearchParams(window.location.search).get('kind')
    return KINDS.find((k) => k.id === asked)?.id ?? 'job'
  })
  const [tuition, setTuition] = useState(NEW_TUITION)
  const [title, setTitle] = useState('')
  const [org, setOrg] = useState('')
  const [area, setArea] = useState('')
  const [field, setField] = useState<FieldId>('software')
  const [workMode, setWorkMode] = useState<WorkMode>('onsite')
  const [paid, setPaid] = useState(true)
  const [payLabel, setPayLabel] = useState('')
  const [rent, setRent] = useState('')
  const [forWhom, setForWhom] = useState<ForWhom>('anyone')
  const [details, setDetails] = useState('')
  const [applyBy, setApplyBy] = useState('')
  const { chosen } = useSession()
  const [communityId, setCommunityId] = useState(chosen?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [photos, setPhotos] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const room = kind === 'to_let'
  const teach = kind === 'tuition'
  // "Let people call me" needs a mobile number in Settings; the number itself is never put in the ad (see listing_phone)
  const [showPhone, setShowPhone] = useState(false)
  const [hasPhone, setHasPhone] = useState(true)
  useEffect(() => {
    void supabase.from('profile_private').select('phone').maybeSingle().then(({ data }) => setHasPhone(Boolean(data?.phone)))
  }, [])

  // small previews of the chosen photos (freed when the list changes)
  useEffect(() => {
    const urls = photos.map((f) => URL.createObjectURL(f))
    setPreviews(urls)
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [photos])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (title.trim().length < 3) return setError(t('Please give it a title.'))
    if (teach && !tuition.subjects.length) return setError(t('Choose at least one subject.'))
    if (teach && !(Number(tuition.rent) > 0)) return setError(t('Please enter the pay for a month.'))
    if (room && !(Number(rent) > 0)) return setError(t('Please enter the monthly rent.'))
    if (room && photos.length === 0) return setError(t('Add at least one photo of the room, so people can see the place.'))
    setBusy(true)
    setError('')
    const ad = {
        circle_id: communityId || null,
        kind,
        title: title.trim(),
        org: org.trim() || (room ? 'House owner' : ''),
        area: area.trim(),
        details: details.trim(),
        apply_by: (!room && !teach && applyBy) || null,
        ...(teach
          ? { ...tuition, rent: Number(tuition.rent), for_whom: tuition.side === 'wanted' ? tuition.for_whom : 'anyone', paid: true }
          : room
          ? { rent: Number(rent), for_whom: forWhom, paid: true, show_phone: showPhone && hasPhone }
          : {
              field,
              work_mode: workMode,
              paid,
              pay_label: payLabel.trim() || (paid ? '' : 'Unpaid'),
            }),
    }
    const { data: id, error } = await once(keyFor(ad), async (key) => {
      const r = await supabase.from('listings').insert(ad as object).select('id').single().setHeader('x-client-key', key)
      return { data: (r.data?.id as string) ?? null, error: r.error }
    })
    if (error) {
      setBusy(false)
      return setError(errorText(error))
    }
    if (room) {
      try {
        await addPhotos({ id, photos: [] } as unknown as Listing, photos)
      } catch (err) {
        // a room ad without photos must not stay live: remove it and let the person try again
        await supabase.from('listings').delete().eq('id', id)
        setBusy(false)
        return setError(t('The photos did not upload, so the ad was not posted. {v1}', { v1: errorText(err) }))
      }
    }
    setBusy(false)
    navigate(`${room ? '/to-let' : '/opportunities'}/${id}`, { replace: true, state: { share: 'new' } })
  }

  return (
    <div className="page pb-8">
      <PageHeader title={t('Post an ad')} subtitle={t('Free · people apply inside the app')} />
      <form onSubmit={submit} className="space-y-4 px-4 md:px-6">
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-4" role="radiogroup" aria-label={t('Kind')}>
          {KINDS.map((k) => (
            <button
              type="button"
              key={k.id}
              role="radio"
              aria-checked={kind === k.id}
              onClick={() => setKind(k.id)}
              className={`h-11 rounded-[10px] text-sm font-medium transition-colors ${
                kind === k.id ? 'bg-ink-900 text-paper' : 'text-ink-700 hover:bg-ink-100'
              }`}
            >
              {k.id === 'to_let' ? t('Room to let') : k.id === 'tuition' ? t(k.label) : t(k.label.slice(0, -1))}
            </button>
          ))}
        </div>

        <Card className="pc-cols space-y-4 p-4">
          {teach && (
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('Kind of ad')}>
              {(Object.entries(SIDES) as [Side, string][]).map(([k, name]) => (
                <button key={k} type="button" role="radio" aria-checked={tuition.side === k} onClick={() => setTuition({ ...tuition, side: k })} className={`h-12 rounded-[12px] text-[15px] font-medium ${tuition.side === k ? 'bg-accent-tint text-accent-strong ring-1 ring-accent-strong/50' : 'glass-lite text-ink-900'}`}>{t(name)}</button>
              ))}
            </div>
          )}
          <PostTo value={communityId} onChange={setCommunityId} />
          <Field label={t('Title')}>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              placeholder={teach ? (tuition.side === 'wanted' ? t('Physics tutor for class 10') : t('Maths lessons for HSC')) : room ? t('Room for a female student') : t('Junior web developer')}
              className={inputClass}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            {!teach && <Field label={room ? t('Who is letting it') : t('Organisation')}>
              <input
                value={org}
                onChange={(e) => setOrg(e.target.value)}
                maxLength={60}
                placeholder={room ? t('House owner') : t('Your company or team')}
                className={inputClass}
              />
            </Field>}
            <Field label={t('Area')} hint={teach ? t('Only the area, never the house.') : undefined}>
              <input
                value={area}
                onChange={(e) => setArea(e.target.value)}
                maxLength={60}
                placeholder={t('Kuril, Dhaka')}
                className={inputClass}
              />
            </Field>
          </div>

          {teach ? (
            <TuitionFields value={tuition} onChange={setTuition} />
          ) : room ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Rent per month (৳)')}>
                <input
                  value={rent}
                  onChange={(e) => setRent(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric"
                  placeholder="6500"
                  className={inputClass}
                />
              </Field>
              <Field label={t('For')}>
                <select
                  value={forWhom}
                  onChange={(e) => setForWhom(e.target.value as ForWhom)}
                  className={inputClass}
                >
                  {Object.entries(FOR_WHOM).map(([k, v]) => (
                    <option key={k} value={k}>
                      {t(v)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('Field')}>
                  <select
                    value={field}
                    onChange={(e) => setField(e.target.value as FieldId)}
                    className={inputClass}
                  >
                    {Object.entries(FIELDS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {t(v)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t('Where')}>
                  <select
                    value={workMode}
                    onChange={(e) => setWorkMode(e.target.value as WorkMode)}
                    className={inputClass}
                  >
                    {Object.entries(WORK_MODES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {t(v)}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('Paid?')}>
                  <select
                    value={paid ? 'yes' : 'no'}
                    onChange={(e) => setPaid(e.target.value === 'yes')}
                    className={inputClass}
                  >
                    <option value="yes">{t('Paid')}</option>
                    <option value="no">{t('Unpaid')}</option>
                  </select>
                </Field>
                <Field label={paid ? t('Pay') : t('What they get')}>
                  <input
                    value={payLabel}
                    onChange={(e) => setPayLabel(e.target.value)}
                    maxLength={40}
                    placeholder={paid ? t('৳15,000 / month') : t('Certificate')}
                    className={inputClass}
                  />
                </Field>
              </div>
            </>
          )}

          {room && (
            <div>
              <p className="mb-1.5 text-sm font-medium text-ink-900">
                {t('Photos')} <span className="font-normal text-ink-500">{t('· at least 1 (3 is better), up to')} {MAX_PHOTOS}</span>
              </p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {previews.map((src, i) => (
                  <div key={src} className="relative aspect-square overflow-hidden rounded-[12px] bg-ink-100">
                    <img src={src} alt={t('Room photo {v1}', { v1: i + 1 })} className="size-full object-cover" />
                    <button
                      type="button"
                      aria-label={t('Remove photo {v1}', { v1: i + 1 })}
                      onClick={() => setPhotos((list) => list.filter((_, j) => j !== i))}
                      className="absolute top-1 right-1 grid size-11 place-items-center rounded-full bg-ink-950/60 text-white"
                    >
                      <X size={15} strokeWidth={2} />
                    </button>
                  </div>
                ))}
                {photos.length < MAX_PHOTOS && (
                  <label className="hairline grid aspect-square cursor-pointer place-items-center rounded-[12px] border-dashed bg-surface/60 text-ink-500 hover:bg-surface">
                    <span className="grid justify-items-center gap-1 text-xs">
                      <ImagePlus size={20} strokeWidth={1.6} /> {t('Add')}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      className="sr-only"
                      onChange={(e) => {
                        const picked = [...(e.target.files ?? [])].filter((f) => f.type.startsWith('image/'))
                        setPhotos((list) => [...list, ...picked].slice(0, MAX_PHOTOS))
                        e.target.value = ''
                      }}
                    />
                  </label>
                )}
              </div>
              <p className="mt-1.5 text-xs text-ink-500">
                {t('Show the room, the bathroom and the building. Photos are made smaller before upload and are deleted when the ad is closed or deleted.')}
              </p>
              <label className={`mt-4 flex items-start gap-3 ${hasPhone ? '' : 'opacity-70'}`}>
                <input type="checkbox" className="mt-1 size-5 shrink-0" checked={showPhone && hasPhone} disabled={!hasPhone} onChange={(e) => setShowPhone(e.target.checked)} />
                <span className="text-sm text-ink-900">
                  {t('Let people call me on my profile number')}
                  <span className="block text-xs text-ink-500">
                    {hasPhone
                      ? t('Off by default. Your number is not written in the ad: a signed-in member taps Call and the app gives it to them (20 requests an hour each).')
                      : <>{t('You have no mobile number saved.')} <Link to="/settings/personal" className="underline">{t('Add one in Settings')}</Link> {t('to turn this on.')}</>}
                  </span>
                </span>
              </label>
            </div>
          )}

          <Field label={t('Details')} hint={teach ? t('Times that suit you, and what matters to you.') : t('What the work or room is like, and who it suits.')}>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={1200}
              rows={4}
              className={`${inputClass} h-auto! py-2.5`}
            />
          </Field>
          {teach && <TuitionSafety />}
          {!room && !teach && (
            <Field label={t('Apply by (optional)')}>
              <DateBoxes label={t('Apply by')} value={applyBy} onChange={setApplyBy} />
            </Field>
          )}
        </Card>

        <p className="px-1 text-xs leading-5 text-ink-500">
          {t('No fees. Applications, CVs and chats stay between you and the other person. A room ad can offer a Call button only if you tick the box above.')}
        </p>
        {error && <Notice>{error}</Notice>}
        <Button type="submit" busy={busy} className="w-full">
          {t('Post it')}
        </Button>
      </form>
    </div>
  )
}
