// One opportunity: details, then either
//  - "Apply" (a note, plus a PDF CV for real jobs and internships), or your application's status, or
//  - for the person who posted it: the applicants, their CVs (private links that last 2 minutes)
//    and Shortlist / Not this time.
// CVs live in the private "cvs" bucket at <listing id>/<applicant id>.pdf; only the applicant and
// the poster can open them. Demo listings never take a CV: no real organisation would receive it.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, CalendarClock, FileText, MapPin, Upload } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { ReportButton } from '../components/ReportSheet'
import { useSession } from '../hooks/useSession'
import { timeAgo } from '../lib/format'
import {
  FIELDS,
  FOR_WHOM,
  MAX_CV_BYTES,
  STATUS_LABEL,
  WORK_MODES,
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
  Spinner,
  inputClass,
} from '../components/ui'
import './opportunities.css'

type Applicant = Application & { name: string }

export default function Opportunity() {
  const { id = '' } = useParams()
  const { session } = useSession()
  const me = session?.user.id ?? ''
  const navigate = useNavigate()
  const [l, setL] = useState<Listing | null | undefined>(undefined)
  const [mine, setMine] = useState<Application | null>(null)
  const [applicants, setApplicants] = useState<Applicant[]>([])
  const [error, setError] = useState('')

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

  if (l === undefined) return <Spinner />
  if (l === null)
    return (
      <EmptyState title="This listing is closed or was removed">
        <Link to="/opportunities" className="text-accent-strong">
          Back to opportunities
        </Link>
      </EmptyState>
    )

  const isPoster = l.poster_id === me
  const facts = [
    l.kind === 'to_let' && l.for_whom ? `For ${FOR_WHOM[l.for_whom].toLowerCase()}` : null,
    l.work_mode ? WORK_MODES[l.work_mode] : null,
    l.field ? FIELDS[l.field] : null,
  ].filter(Boolean)

  return (
    <div className="mx-auto max-w-[720px] px-4 pt-4 pb-8 md:px-6">
      <div className="mb-3 flex items-center justify-between">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex h-9 items-center gap-1.5 rounded-[10px] px-2 text-sm text-ink-700 hover:bg-ink-100"
        >
          <ArrowLeft size={17} strokeWidth={1.75} /> Back
        </button>
        {!isPoster && <ReportButton kind="listing" target={l.id} targetUser={l.poster_id} />}
      </div>

      <Card className="p-5">
        <p className="flex items-center gap-2 text-[13px] text-ink-500">
          {l.org}
          {l.is_demo && <span className="opp-demo">Demo</span>}
        </p>
        <h1 className="mt-1 text-[22px] leading-7 font-semibold tracking-tight text-ink-950">
          {l.title}
        </h1>
        <p className="mt-2 text-[17px] font-semibold text-accent-strong">{priceLine(l)}</p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-ink-700">
          <span className="inline-flex items-center gap-1.5">
            <MapPin size={15} strokeWidth={1.75} className="text-ink-500" /> {l.area || 'Not given'}
          </span>
          {l.apply_by && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock size={15} strokeWidth={1.75} className="text-ink-500" /> Apply by{' '}
              {new Date(l.apply_by).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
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
        {l.details && (
          <p className="mt-4 text-[15px] leading-6 whitespace-pre-line text-ink-900">{l.details}</p>
        )}
        <p className="mt-4 text-xs text-ink-500">Posted {timeAgo(l.created_at)}</p>
      </Card>

      {l.is_demo && (
        <div className="mt-3">
          <Notice tone="info">
            This is a demo listing with a made-up organisation. You can try applying: your note is
            saved so you can see the steps, but no CV is uploaded and nobody receives it.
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
          <PosterPanel listing={l} applicants={applicants} reload={load} />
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
  const needsCv = l.kind !== 'to_let' && !l.is_demo
  const [note, setNote] = useState('')
  const [cv, setCv] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function pick(file: File | undefined) {
    setError('')
    if (!file) return setCv(null)
    if (file.type !== 'application/pdf') return setError('Please choose a PDF file.')
    if (file.size > MAX_CV_BYTES) return setError('The PDF is over 2 MB. Please make it smaller.')
    setCv(file)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (needsCv && !cv) return setError('Please attach your CV as a PDF.')
    setBusy(true)
    setError('')
    try {
      let path: string | null = null
      if (needsCv && cv) {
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
      onDone()
    } catch (err) {
      setError(errorText(err))
    }
    setBusy(false)
  }

  return (
    <Card className="p-5">
      <h2 className="text-[17px] font-semibold text-ink-950">
        {l.kind === 'to_let' ? 'Ask about this room' : 'Apply'}{' '}
        <span className="text-sm font-normal text-ink-500">· free</span>
      </h2>
      <form onSubmit={submit} className="mt-3 space-y-3">
        <Field
          label={l.kind === 'to_let' ? 'Message to the owner' : 'Short note'}
          hint="Don’t write your phone number here: you can share it later if both of you agree."
        >
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder={
              l.kind === 'to_let'
                ? 'When would you like to see it? Who will live there?'
                : 'Why you fit, in two or three lines'
            }
            className={`${inputClass} h-auto! py-2.5`}
          />
        </Field>
        {needsCv && (
          <label className="hairline flex cursor-pointer items-center gap-3 rounded-[12px] border-dashed bg-surface/60 px-4 py-3.5 hover:bg-surface">
            {cv ? (
              <FileText size={20} strokeWidth={1.5} className="text-accent-strong" />
            ) : (
              <Upload size={20} strokeWidth={1.5} className="text-ink-500" />
            )}
            <span className="min-w-0 flex-1 text-sm">
              <span className="block truncate font-medium text-ink-900">
                {cv ? cv.name : 'Add your CV (PDF, up to 2 MB)'}
              </span>
              <span className="block text-xs text-ink-500">
                Only the person who posted this can open it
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
          {l.kind === 'to_let' ? 'Send message' : 'Send application'}
        </Button>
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
    if (!window.confirm('Withdraw your application?')) return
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
      <p className="text-[13px] text-ink-500">Your application · {timeAgo(app.created_at)}</p>
      <p className="mt-1 text-[17px] font-semibold text-ink-950">{STATUS_LABEL[app.status]}</p>
      {app.note && <p className="mt-2 text-sm leading-5 text-ink-700">“{app.note}”</p>}
      {app.cv_path && <p className="mt-2 text-xs text-ink-500">CV attached</p>}
      {error && (
        <div className="mt-3">
          <Notice>{error}</Notice>
        </div>
      )}
      <Button kind="secondary" busy={busy} onClick={withdraw} className="mt-4 w-full">
        Withdraw
      </Button>
    </Card>
  )
}

function PosterPanel({
  listing,
  applicants,
  reload,
}: {
  listing: Listing
  applicants: Applicant[]
  reload: () => void
}) {
  const navigate = useNavigate()
  const [error, setError] = useState('')

  async function openCv(a: Applicant) {
    if (!a.cv_path) return
    const { data, error } = await supabase.storage.from('cvs').createSignedUrl(a.cv_path, 120)
    if (error || !data) return setError(errorText(error))
    window.open(data.signedUrl, '_blank', 'noopener')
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

  async function close() {
    if (!window.confirm('Close this listing? People will no longer see it.')) return
    const { error } = await supabase.from('listings').update({ active: false }).eq('id', listing.id)
    if (error) return setError(errorText(error))
    navigate('/opportunities')
  }

  return (
    <section>
      <h2 className="mb-2 px-1 text-[15px] font-semibold text-ink-950">
        Applicants <span className="font-normal text-ink-500">· {applicants.length}</span>
      </h2>
      {error && (
        <div className="mb-2">
          <Notice>{error}</Notice>
        </div>
      )}
      {applicants.length === 0 ? (
        <Card className="p-5 text-sm text-ink-500">No one has applied yet.</Card>
      ) : (
        <div className="space-y-2.5">
          {applicants.map((a) => (
            <Card key={a.id} className="p-4">
              <div className="flex items-center gap-3">
                <Avatar name={a.name} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium text-ink-950">{a.name}</p>
                  <p className="text-xs text-ink-500">
                    {STATUS_LABEL[a.status]} · {timeAgo(a.created_at)}
                  </p>
                </div>
                {a.cv_path && (
                  <button
                    onClick={() => openCv(a)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-accent-tint px-3 text-[13px] font-medium text-accent-strong"
                  >
                    <FileText size={15} strokeWidth={1.75} /> CV
                  </button>
                )}
              </div>
              {a.note && <p className="mt-2 text-sm leading-5 text-ink-700">“{a.note}”</p>}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button
                  kind="secondary"
                  className="h-10!"
                  disabled={a.status === 'shortlisted'}
                  onClick={() => setStatus(a, 'shortlisted')}
                >
                  Shortlist
                </Button>
                <Button
                  kind="quiet"
                  className="h-10!"
                  disabled={a.status === 'declined'}
                  onClick={() => setStatus(a, 'declined')}
                >
                  Not this time
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Button kind="danger" onClick={close} className="mt-4 w-full">
        Close this listing
      </Button>
    </section>
  )
}
