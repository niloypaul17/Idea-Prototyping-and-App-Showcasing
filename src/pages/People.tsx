// People (/people): search for someone, follow them or ask to shake hands (same community only), and answer
// handshake and follow requests.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Lock, Search, Users } from 'lucide-react'
import { Avatar, Card, EmptyState, PageHeader, Spinner } from '../components/ui'
import { PersonActions } from '../components/PersonActions'
import { answerFollow, answerShake, peopleRequests, searchPeople, type Person, type Request } from '../lib/people'
import { errorText } from '../lib/supabase'
import { t as tr } from '../lib/i18n'

export default function People() {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Person[] | null>(null)
  const [reqs, setReqs] = useState<Request[]>([])
  const [error, setError] = useState('')

  const loadReqs = () => peopleRequests().then(setReqs, () => {})
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadReqs()
  }, [])
  useEffect(() => {
    if (q.trim().length < 2) return void setFound(null)
    const t = setTimeout(() => searchPeople(q).then((r) => (setFound(r), setError('')), (e) => setError(errorText(e))), 300)
    return () => clearTimeout(t)
  }, [q])

  async function answer(r: Request, ok: boolean) {
    try {
      await (r.kind === 'handshake' ? answerShake(r.user_id, ok) : answerFollow(r.user_id, ok))
      void loadReqs()
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <div className="page-wide px-4 pb-10 md:px-6">
      <div className="-mx-4 md:-mx-6">
        <PageHeader title={tr('People')} subtitle={tr('Find someone to follow. You can shake hands only with people in your community.')} icon={Users} />
      </div>
      <div className="relative mt-4">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-500" aria-hidden />
        <label htmlFor="people-q" className="sr-only">{tr('Search people by name')}</label>
        <input id="people-q" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" placeholder={tr('Search by name')} className="h-12 w-full rounded-[14px] border border-ink-300 bg-surface pl-10 pr-3 text-[16px] text-ink-950 placeholder:text-ink-500" />
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-urgent">{error}</p>}

      {found === null && !error && q.trim().length >= 2 && <Spinner label={tr('Loading')} rows={2} />}
      {found !== null && (
        <ul className="mt-4 grid grid-cols-1 gap-2 lg:grid-cols-2 2xl:grid-cols-3 [&>:only-child]:col-span-full" aria-label={tr('Search results')}>
          {found.length === 0 && <li><EmptyState title={tr('Nobody found')}>{tr('Try the start of a first or last name.')}</EmptyState></li>}
          {found.map((p) => (
            <li key={p.id}>
              <Card className="flex flex-wrap items-center gap-3 p-3">
                <Link to={`/u/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={p.full_name} photo={p.avatar} size={44} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 truncate text-[15px] font-semibold text-ink-950">{p.full_name}{p.is_private && <Lock size={13} aria-label={tr('Private account')} />}</span>
                    <span className="block text-xs text-ink-700">{p.same_community ? tr('In your community') : tr('Another community')}</span>
                  </span>
                </Link>
                <PersonActions id={p.id} relation={p.relation} sameCommunity={p.same_community} onChange={(relation) => setFound((l) => (l ?? []).map((x) => (x.id === p.id ? { ...x, relation } : x)))} />
              </Card>
            </li>
          ))}
        </ul>
      )}

      {reqs.length > 0 && (
        <section className="mt-6" aria-label={tr('Requests')}>
          <h2 className="text-[17px] font-semibold text-ink-950">{tr('Requests')}</h2>
          <ul className="mt-2 grid grid-cols-1 gap-2 lg:grid-cols-2 2xl:grid-cols-3">
            {reqs.map((r) => (
              <li key={r.kind + r.user_id}>
                <Card className="flex items-center gap-3 p-3">
                  <Avatar name={r.full_name} photo={r.avatar} size={44} />
                  <Link to={`/u/${r.user_id}`} className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-ink-950">{r.full_name}</span>
                    <span className="block text-xs text-ink-700">{r.kind === 'handshake' ? tr('Wants to shake hands') : tr('Wants to follow you')}</span>
                  </Link>
                  <button type="button" onClick={() => void answer(r, true)} className="btn-primary h-11 px-3 text-sm">{tr('Accept')}</button>
                  <button type="button" onClick={() => void answer(r, false)} className="btn-glass h-11 px-3 text-sm">{tr('Decline')}</button>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
