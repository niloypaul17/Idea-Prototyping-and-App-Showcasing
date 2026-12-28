// One opportunity: details, then either
//  - "Apply" (a note, plus a PDF CV for real jobs and internships), or your application's status, or
//  - for the person who posted it: the applicants, their CVs (private links that last 2 minutes)
//    and Shortlist / Not this time.
// CVs live in the private "cvs" bucket at <listing id>/<applicant id>.pdf; only the applicant and
// the poster can open them. Demo listings never take a CV: no real organisation would receive it.
// Applying for a job is one tap with the CV saved in Settings (it is copied to this ad's folder).
// To-let ads show their photos; the poster adds or removes them, marks the ad done or deletes it
// (photos and CVs are then deleted from storage: src/lib/listingPhotos.ts).
import { didSomething } from '../lib/push'
import { openTab } from '../lib/openTab'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { CalendarClock, Check, FileText, ImagePlus, MapPin, Phone, SquarePen, Trash2, Upload, X } from 'lucide-react'
import { Sparkles } from 'lucide-react'
import { aiTask } from '../lib/aiTask'
import { EnquiryChat } from '../components/EnquiryChat'
import { ShareAfter } from '../components/ShareAfter'
import { TuitionSafety } from '../components/TuitionFields'
import { addPhotos, closeListing, deleteListing, photoFile, photoUrl, removePhoto } from '../lib/listingPhotos'
import { supabase, errorText } from '../lib/supabase'
import { ReportButton } from '../components/ReportSheet'
import { useSession } from '../hooks/useSession'
import { timeAgo } from '../lib/format'
import {
  MAX_CV_BYTES,
  MAX_PHOTOS,
  STATUS_LABEL,
  byChat,
  factsOf,
  priceLine,
  type Application,
  type Listing,
} from '../lib/opportunities'
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  Field,
  Notice,
  BackButton,
  Spinner,
  inputClass,
} from '../components/ui'
import './opportunities.css'
import { locale, t } from '../lib/i18n'

type Applicant = Application & { name: string }

export default function Opportunity() {
  const { id = '' } = useParams()
  const { session } = useSession()
  const me = session?.user.id ?? ''
  const [l, setL] = useState<Listing | null | undefined>(undefined)
  const [mine, setMine] = useState<Application | null>(null)
  const [applicants, setApplicants] = useState<Applicant[]>([])
  const photoError = (useLocation().state as { photoError?: string } | null)?.photoError ?? ''
  const [error, setError] = useState(photoError ? `The ad is posted, but a photo did not upload: ${photoError}` : '')

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('listings').select('*').eq('id', id).maybeSingle()
    if (error) setError(errorText(error))
    const listing = data as Listing | null
    setL(listing)
    if (!listing) return
    if (listing.poster_id === me) {
      const { data: apps } = await supabase
        .from('applications')
        .select('*')
        .eq('listing_id', id)
        .order('created_at', { ascending: false })
      const rows = (apps as Application[]) ?? []
      const { data: people } = rows.length
        ? await supabase
            .from('profiles')
            .select('id, full_name')
            .in(
              'id',
              rows.map((r) => r.applicant_id),
            )
        : { data: [] }
      const names = new Map((people ?? []).map((p) => [p.id, p.full_name as string]))
      setApplicants(rows.map((r) => ({ ...r, name: names.get(r.applicant_id) || 'Member' })))
    } else {
      const { data: app } = await supabase
        .from('applications')
        .select('*')
        .eq('listing_id', id)
        .eq('applicant_id', me)
        .maybeSingle()
      setMine(app as Application | null)
    }
  }, [id, me])

  useEffect(() => {
    void load()
  }, [load])

  if (l === undefined)
    return (
      <div className="page px-4 pt-4 pb-8 md:px-6">
        <BackButton />
        <Spinner shape="post" rows={1} />
      </div>
    )
  if (l === null)
    return (
      <EmptyState title={t('This listing is closed or was removed')}>
        <Link to="/opportunities" className="text-accent-strong">
          {t('Back to jobs and rooms')}
        </Link>
      </EmptyState>
    )

  const isPoster = l.poster_id === me
  const facts = factsOf(l)

  return (
    <div className="page px-4 pt-4 pb-8 md:px-6">
      <div className="mb-3 flex items-center justify-between">
        <BackButton />
        {l.active && !l.is_demo && (
          <ShareAfter
            auto="new"
            className="btn-glass ml-auto h-11 gap-2 px-3 text-sm"
            item={{
              event: { kind: l.kind === 'internship' ? 'job' : l.kind, ref: l.id, title: l.title },
              title: l.title,
              words: l.kind === 'to_let' ? t('Room to let: {title}', { title: l.title }) : l.kind === 'tuition' ? t('Tuition: {title}', { title: l.title }) : t('Job: {title}', { title: l.title }),
              under: [t(priceLine(l)), l.area, l.kind === 'tuition' ? facts.slice(0, 4).join(' · ') : ''],
              picture: l.photos?.length ? () => photoFile(l.photos![0]) : undefined,
            }}
          >
            <SquarePen size={16} aria-hidden /> {t('Share')}
          </ShareAfter>
        )}
        {!isPoster && <ReportButton kind="listing" target={l.id} targetUser={l.poster_id} />}
      </div>

      <Card className="p-5">
        <p className="flex items-center gap-2 text-sm text-ink-500">
          {l.org}
          {l.is_demo && <span className="opp-demo">{t('Demo')}</span>}
        </p>
        <h1 className="mt-1 text-[22px] leading-7 font-semibold tracking-tight text-ink-950">
          {l.title}
        </h1>
        <p className="mt-2 text-[17px] font-semibold text-accent-strong">{priceLine(l)}</p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-ink-700">
          <span className="inline-flex items-center gap-1.5">
            <MapPin size={15} strokeWidth={1.75} className="text-ink-500" /> {l.area || t('Not given')}
          </span>
          {l.apply_by && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock size={15} strokeWidth={1.75} className="text-ink-500" /> {t('Apply by')}{' '}
              {new Date(l.apply_by).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })}
            </span>
          )}
        </div>
        {facts.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {facts.map((f) => (
              <span key={f} className="rounded-md bg-ink-100 px-2.5 py-1 text-xs text-ink-700">
                {f}
              </span>
            ))}
          </div>
        )}
        {l.kind === 'to_let' && (l.photos?.length ?? 0) > 0 && <Gallery photos={l.photos ?? []} />}
        {l.details && (
          <p className="mt-4 text-base leading-6 whitespace-pre-line text-ink-900">{l.details}</p>
        )}
        <p className="mt-4 text-xs text-ink-500">{t('Posted')} {timeAgo(l.created_at)}</p>
      </Card>

      {l.kind === 'to_let' && l.show_phone && l.active && !isPoster && <CallButton listingId={l.id} />}

      {l.is_demo && (
        <div className="mt-3">
          <Notice tone="info">
            {t('Demo listing, made-up organisation. You can try applying; no CV is sent to anyone.')}
          </Notice>
        </div>
      )}
      {error && (
        <div className="mt-3">
          <Notice>{error}</Notice>
        </div>
      )}

      <div className="mt-4">
        {isPoster ? (
          <PosterPanel listing={l} applicants={applicants} reload={load} me={me} />
        ) : mine ? (
          <MyApplication app={mine} listing={l} me={me} reload={load} />
        ) : (
          <ApplyForm listing={l} me={me} onDone={load} />
        )}
      </div>
    </div>
  )
}

function ApplyForm({
  listing: l,
  me,
  onDone,
}: {
  listing: Listing
  me: string
  onDone: () => void
}) {
  const chats = byChat(l.kind)
  const needsCv = !chats && !l.is_demo
  const profileCv = useSession().privateProfile?.cv_path ?? null
  const [useProfileCv, setUseProfileCv] = useState(Boolean(profileCv))
  const [note, setNote] = useState('')
  const [tip, setTip] = useState<{ fit: string; opener: string } | null>(null)
  const [tipBusy, setTipBusy] = useState(false)
  const [tipError, setTipError] = useState('')
  // Optional, on tap only: how my listed skills fit this ad, and a first line to start the note
  async function getTip() {
    setTipBusy(true)
    setTipError('')
    const r = await aiTask<{ fit: string; opener: string }>('job_tip', { listing_id: l.id })
    setTipBusy(false)
    if (r.ok) setTip(r.data)
    else setTipError(r.message)
  }
  const [cv, setCv] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function pick(file: File | undefined) {
    setError('')
    if (!file) return setCv(null)
    if (file.type !== 'application/pdf') return setError(t('Please choose a PDF file.'))
    if (file.size > MAX_CV_BYTES) return setError(t('The PDF is over 2 MB. Please make it smaller.'))
    setCv(file)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const oneTap = needsCv && useProfileCv && Boolean(profileCv)
    if (needsCv && !oneTap && !cv) return setError(t('Please attach your CV as a PDF.'))
    setBusy(true)
    setError('')
    try {
      let path: string | null = null
      if (oneTap && profileCv) {
        // one tap: a copy of the CV saved in Settings goes to this ad's folder
        path = `${l.id}/${me}.pdf`
        await supabase.storage.from('cvs').remove([path]) // clear a half-finished earlier try
        const cp = await supabase.storage.from('cvs').copy(profileCv, path)
        if (cp.error) throw cp.error
      } else if (needsCv && cv) {
        path = `${l.id}/${me}.pdf`
        await supabase.storage.from('cvs').remove([path]) // clear a half-finished earlier try
        const up = await supabase.storage
          .from('cvs')
          .upload(path, cv, { contentType: 'application/pdf' })
        if (up.error) throw up.error
      }
      const { error } = await supabase.rpc('apply_to_listing', {
        p_listing: l.id,
        p_note: note,
        p_cv_path: path,
      })
      if (error) throw error
      didSomething()
      onDone()
    } catch (err) {
      setError(errorText(err))
    }
    setBusy(false)
  }

  return (
    <Card className="p-5">
      <h2 className="text-[17px] font-semibold text-ink-950">
        {l.kind === 'to_let' ? t('Ask about this room') : chats ? t('Contact') : t('Apply')}{' '}
        <span className="text-sm font-normal text-ink-500">{t('· free')}</span>
      </h2>
      {l.kind === 'tuition' && <div className="mt-3"><TuitionSafety /></div>}
      {!chats && (
        <div className="mt-3 space-y-2">
          <Button kind="quiet" type="button" busy={tipBusy} onClick={() => void getTip()}>
            <Sparkles size={16} strokeWidth={1.75} aria-hidden /> {t('How do I fit this?')}
          </Button>
          {tipError && <Notice tone="caution">{tipError}</Notice>}
          {tip && (
            <div className="rounded-[12px] bg-ink-100/60 p-3 text-sm leading-5 text-ink-700">
              <p>{tip.fit}</p>
              <button type="button" className="mt-2 text-accent-strong underline" onClick={() => setNote(tip.opener)}>
                {t('Use this first line')}
              </button>
              <p className="mt-1 text-xs text-ink-500">{t('AI draft from your listed skills. Check it is true before you send.')}</p>
            </div>
          )}
        </div>
      )}
      <form onSubmit={submit} className="mt-3 space-y-3">
        <Field
          label={l.kind === 'to_let' ? t('Message to the owner') : chats ? t('Your message') : t('Short note')}
          hint={l.kind === 'to_let' ? t('This starts a private chat with the owner. Ask about the rent, the dates or a visit.') : chats ? t('This starts a private chat. Ask about the days, the times and the pay.') : t('Don’t write your phone number here: you can share it later if both of you agree.')}
        >
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder={
              l.kind === 'to_let'
                ? t('When would you like to see it? Who will live there?')
                : chats ? t('What do you study or teach? Which days suit you?') : t('Why you fit, in two or three lines')
            }
            className={`${inputClass} h-auto! py-2.5`}
          />
        </Field>
        {needsCv && profileCv && (
          <button
            type="button"
            role="switch"
            aria-checked={useProfileCv}
            onClick={() => setUseProfileCv((v) => !v)}
            className={`hairline flex w-full items-center gap-3 rounded-[12px] px-4 py-3.5 text-left ${useProfileCv ? 'bg-accent-tint' : 'bg-surface/60'}`}
          >
            <span className={`grid size-6 shrink-0 place-items-center rounded-full ${useProfileCv ? 'bg-accent text-on-accent' : 'hairline text-transparent'}`}>
              <Check size={14} strokeWidth={2.5} />
            </span>
            <span className="min-w-0 flex-1 text-sm">
              <span className="block font-medium text-ink-900">{t('Send the CV from my profile')}</span>
              <span className="block text-xs text-ink-500">{t('The one saved in Settings. Only the person who posted this can open it')}</span>
            </span>
          </button>
        )}
        {needsCv && !(profileCv && useProfileCv) && (
          <label className="hairline flex cursor-pointer items-center gap-3 rounded-[12px] border-dashed bg-surface/60 px-4 py-3.5 hover:bg-surface">
            {cv ? (
              <FileText size={20} strokeWidth={1.5} className="text-accent-strong" />
            ) : (
              <Upload size={20} strokeWidth={1.5} className="text-ink-500" />
            )}
            <span className="min-w-0 flex-1 text-sm">
              <span className="block truncate font-medium text-ink-900">
                {cv ? cv.name : t('Add your CV (PDF, up to 2 MB)')}
              </span>
              <span className="block text-xs text-ink-500">
                {t('Only the person who posted this can open it')}
              </span>
            </span>
            <input
              type="file"
              accept="application/pdf"
              className="sr-only"
              onChange={(e) => pick(e.target.files?.[0])}
            />
          </label>
        )}
        {error && <Notice>{error}</Notice>}
        <Button type="submit" busy={busy} className="w-full">
          {chats ? t('Send message') : profileCv && useProfileCv ? t('Apply with my CV') : t('Send application')}
        </Button>
        {needsCv && !profileCv && (
          <p className="text-center text-xs text-ink-500">
            {t('Save your CV in')} <Link to="/settings/cv" className="text-accent-strong underline">{t('Settings')}</Link> {t('to apply with one tap next time.')}
          </p>
        )}
      </form>
    </Card>
  )
}

function MyApplication({
  app,
  listing,
  me,
  reload,
}: {
  app: Application
  listing: Listing
  me: string
  reload: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function withdraw() {
    if (!window.confirm(byChat(listing.kind) ? t('Close this chat? Its messages are deleted.') : t('Withdraw your application?'))) return
    setBusy(true)
    const { error } = await supabase.from('applications').delete().eq('id', app.id)
    if (!error && app.cv_path)
      await supabase.storage.from('cvs').remove([`${listing.id}/${me}.pdf`])
    if (error) setError(errorText(error))
    setBusy(false)
    reload()
  }

  return (
    <Card className="p-5">
      {byChat(listing.kind) ? (
        <>
          <p className="mb-2 text-[15px] font-semibold text-ink-950">{listing.kind === 'to_let' ? t('Your chat with the owner') : t('Your chat about this ad')}</p>
          <EnquiryChat applicationId={app.id} me={me} applicantId={app.applicant_id} firstNote={app.note} firstAt={app.created_at} otherName={listing.kind === 'to_let' ? 'the owner' : 'them'} open={listing.active} />
        </>
      ) : (
        <>
          <p className="text-sm text-ink-500">{t('Your application ·')} {timeAgo(app.created_at)}</p>
          <p className="mt-1 text-[17px] font-semibold text-ink-950">{t(STATUS_LABEL[app.status])}</p>
          {app.note && <p className="mt-2 text-sm leading-5 text-ink-700">“{t(app.note)}”</p>}
        </>
      )}
      {app.cv_path && <p className="mt-2 text-xs text-ink-500">{t('CV attached')}</p>}
      {error && (
        <div className="mt-3">
          <Notice>{error}</Notice>
        </div>
      )}
      <Button kind="secondary" busy={busy} onClick={withdraw} className="mt-4 w-full">
        {listing.kind === 'to_let' ? t('Close this chat') : t('Withdraw')}
      </Button>
    </Card>
  )
}

function PosterPanel({
  listing,
  applicants,
  reload,
  me,
}: {
  listing: Listing
  applicants: Applicant[]
  reload: () => void
  me: string
}) {
  const navigate = useNavigate()
  const [error, setError] = useState('')

  async function openCv(a: Applicant) {
    if (!a.cv_path) return
    const path = a.cv_path
    let failed: unknown
    await openTab(async () => {
      const { data, error } = await supabase.storage.from('cvs').createSignedUrl(path, 120)
      failed = error
      return data?.signedUrl
    })
    if (failed) return setError(errorText(failed))
    if (a.status === 'sent') await setStatus(a, 'seen')
  }

  async function setStatus(a: Applicant, status: 'seen' | 'shortlisted' | 'declined') {
    const { error } = await supabase.rpc('set_application_status', {
      p_application: a.id,
      p_status: status,
    })
    if (error) setError(errorText(error))
    reload()
  }

  const [busy, setBusy] = useState<'' | 'done' | 'delete'>('')
  const room = listing.kind === 'to_let'

  async function finish(how: 'done' | 'delete') {
    const ask =
      how === 'done'
        ? `Mark this ${room ? 'room as rented' : 'ad as filled'}? People will no longer see it, and its photos and CVs are deleted.`
        : 'Delete this ad for good? Its photos, CVs and applications are deleted too.'
    if (!window.confirm(ask)) return
    setBusy(how)
    setError('')
    try {
      await (how === 'done' ? closeListing(listing) : deleteListing(listing))
      navigate(listing.kind === 'to_let' ? '/to-let' : '/opportunities', { replace: true })
    } catch (err) {
      setError(errorText(err))
      setBusy('')
    }
  }

  return (
    <section>
      {room && listing.active && <PhotoManager listing={listing} reload={reload} />}
      <h2 className="mb-2 px-1 text-[15px] font-semibold text-ink-950">
        {t('Applicants')} <span className="font-normal text-ink-500">· {applicants.length}</span>
      </h2>
      {error && (
        <div className="mb-2">
          <Notice>{error}</Notice>
        </div>
      )}
      {applicants.length === 0 ? (
        <Card className="p-5 text-sm text-ink-500">{t('No one has applied yet.')}</Card>
      ) : (
        <div className="space-y-2.5">
          {applicants.map((a) => (
            <Card key={a.id} className="p-4">
              <div className="flex items-center gap-3">
                <Avatar name={a.name} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium text-ink-950">{a.name}</p>
                  <p className="text-xs text-ink-500">
                    {t(STATUS_LABEL[a.status])} · {timeAgo(a.created_at)}
                  </p>
                </div>
                {a.cv_path && (
                  <button
                    onClick={() => openCv(a)}
                    className="inline-flex h-11 items-center gap-1.5 rounded-[10px] bg-accent-tint px-3 text-sm font-medium text-accent-strong"
                  >
                    <FileText size={15} strokeWidth={1.75} /> {t('CV')}
                  </button>
                )}
              </div>
              {byChat(listing.kind) ? (
                <ApplicantChat a={a} me={me} open={listing.active} />
              ) : (
                a.note && <p className="mt-2 text-sm leading-5 text-ink-700">“{t(a.note)}”</p>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button
                  kind="secondary"
                  className="h-11!"
                  disabled={a.status === 'shortlisted'}
                  onClick={() => setStatus(a, 'shortlisted')}
                >
                  {t('Shortlist')}
                </Button>
                <Button
                  kind="quiet"
                  className="h-11!"
                  disabled={a.status === 'declined'}
                  onClick={() => setStatus(a, 'declined')}
                >
                  {t('Not this time')}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {listing.active && (
          <Button kind="secondary" busy={busy === 'done'} disabled={busy !== ''} onClick={() => void finish('done')}>
            <Check size={16} strokeWidth={2} /> {room ? t('Mark as rented') : t('Mark as filled')}
          </Button>
        )}
        <Button kind="danger" busy={busy === 'delete'} disabled={busy !== ''} onClick={() => void finish('delete')}>
          <Trash2 size={16} strokeWidth={1.8} /> {t('Delete ad')}
        </Button>
      </div>
    </section>
  )
}

// The poster's view of one enquiry: the chat opens under the person's name
function ApplicantChat({ a, me, open }: { a: Applicant; me: string; open: boolean }) {
  const [show, setShow] = useState(false)
  return (
    <div className="mt-2">
      {!show && a.note && <p className="text-sm leading-5 text-ink-700">“{t(a.note)}”</p>}
      <Button kind="secondary" className="mt-2 h-11! w-full" onClick={() => setShow((v) => !v)} aria-expanded={show}>
        {show ? t('Hide chat') : t('Chat with {name}', { name: a.name })}
      </Button>
      {show && (
        <div className="mt-2">
          <EnquiryChat applicationId={a.id} me={me} applicantId={a.applicant_id} firstNote={a.note} firstAt={a.created_at} otherName={a.name} open={open} />
        </div>
      )}
    </div>
  )
}

// "Call": the owner agreed to be called. The number is fetched only when you tap (the database counts it:
// 20 an hour), then the phone's dialler opens. The number is also shown, for computers without a phone app.
function CallButton({ listingId }: { listingId: string }) {
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function reveal() {
    setBusy(true)
    setError('')
    const { data, error: e } = await supabase.rpc('listing_phone', { p_listing: listingId })
    setBusy(false)
    if (e) return setError(errorText(e))
    if (!data) return setError(t('The owner has no number to show.'))
    setPhone(data as string)
    window.location.href = `tel:${data as string}`
  }
  return (
    <div className="mt-3">
      <Button kind="secondary" busy={busy} onClick={() => void reveal()} className="w-full">
        <Phone size={17} aria-hidden /> {phone ? t('Call {phone}', { phone }) : t('Call the owner')}
      </Button>
      {error && <p role="alert" className="mt-1 text-xs text-urgent">{error}</p>}
      <p className="mt-1 px-1 text-xs text-ink-500">{t('The owner chose to show their number. Be polite; you can also chat below.')}</p>
    </div>
  )
}

// To-let photos: swipe through them; tap one to see it full size
function Gallery({ photos }: { photos: string[] }) {
  return (
    <div className="-mx-5 mt-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
      {photos.map((p, i) => (
        <a
          key={p}
          href={photoUrl(p)}
          target="_blank"
          rel="noopener"
          className="aspect-[4/3] w-[78%] shrink-0 snap-center overflow-hidden rounded-[14px] bg-ink-100 sm:w-[46%]"
        >
          <img src={photoUrl(p)} alt={t('Room photo {v1}', { v1: i + 1 })} loading="lazy" className="size-full object-cover" />
        </a>
      ))}
    </div>
  )
}

// The poster adds or removes room photos (up to 6)
function PhotoManager({ listing, reload }: { listing: Listing; reload: () => void }) {
  const photos = listing.photos ?? []
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (err) {
      setError(errorText(err))
    }
    setBusy(false)
    reload()
  }

  return (
    <Card className="mb-4 p-4">
      <p className="text-[15px] font-semibold text-ink-950">
        {t('Photos')} <span className="font-normal text-ink-500">· {photos.length} {t('of')} {MAX_PHOTOS}</span>
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {photos.map((p, i) => (
          <div key={p} className="relative aspect-square overflow-hidden rounded-[12px] bg-ink-100">
            <img src={photoUrl(p)} alt={t('Room photo {v1}', { v1: i + 1 })} className="size-full object-cover" />
            <button
              type="button"
              aria-label={t('Delete photo {v1}', { v1: i + 1 })}
              disabled={busy}
              onClick={() => void run(() => removePhoto(listing, p))}
              className="absolute top-1 right-1 grid size-11 place-items-center rounded-full bg-ink-950/60 text-white"
            >
              <X size={15} strokeWidth={2} />
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <label className={`hairline grid aspect-square place-items-center rounded-[12px] border-dashed bg-surface/60 text-ink-500 ${busy ? 'opacity-60' : 'cursor-pointer hover:bg-surface'}`}>
            <span className="grid justify-items-center gap-1 text-xs">
              <ImagePlus size={20} strokeWidth={1.6} /> {busy ? t('Adding…') : t('Add')}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={busy}
              className="sr-only"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])]
                e.target.value = ''
                if (files.length) void run(() => addPhotos(listing, files))
              }}
            />
          </label>
        )}
      </div>
      {error && (
        <div className="mt-2">
          <Notice>{error}</Notice>
        </div>
      )}
    </Card>
  )
}
