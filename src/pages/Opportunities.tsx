// Opportunities: jobs, internships and rooms to let, free to post and free to apply.
// Tabs pick the kind; filters narrow the list (filterListings in src/lib/opportunities.ts).
// Featured listings sit in a swipeable cover-flow row at the top.
// Demo listings use made-up organisations and carry a "Demo" badge.
import '../lib/plainGlass'
import { GlassTabs } from '@/components/liquid-glass/glass-tabs'
import { CommunityChips } from '../components/CommunityPick'
import { CommunityTag } from '../components/CommunityTag'
import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import {
  BriefcaseBusiness,
  GraduationCap,
  Home as HomeIcon,
  Plus,
  Search,
  Pin,
} from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { photoUrl } from '../lib/listingPhotos'
import {
  FIELDS,
  FOR_WHOM,
  KINDS,
  WORK_MODES,
  filterListings,
  listingPath,
  priceLine,
  type Field,
  type ForWhom,
  type Listing,
  type ListingKind,
  type WorkMode,
} from '../lib/opportunities'
import { EmptyState, Notice, PageHeader, Spinner } from '../components/ui'
import './opportunities.css'
import { moneyLocale, t } from '../lib/i18n'

const KIND_ICON = { job: BriefcaseBusiness, internship: GraduationCap, to_let: HomeIcon }
const RENTS = [5000, 8000, 10000, 15000, 25000]
const selectClass =
  'hairline h-9 shrink-0 rounded-[10px] bg-surface/80 px-3 text-sm text-ink-900 focus:border-accent-strong focus:outline-none'

// fixedKind="to_let" = the To-let page: only rooms, no kind tabs. Without it: Jobs and internships.
export default function Opportunities({ fixedKind }: { fixedKind?: ListingKind }) {
  const [params, setParams] = useSearchParams()
  const tabs = KINDS.filter((k) => k.id !== 'to_let')
  const kind = (
    fixedKind ?? (tabs.some((k) => k.id === params.get('kind')) ? params.get('kind') : 'job')
  ) as ListingKind
  const toLet = fixedKind === 'to_let'
  const [all, setAll] = useState<Listing[] | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [field, setField] = useState<Field | ''>('')
  const [workMode, setWorkMode] = useState<WorkMode | ''>('')
  const [paidOnly, setPaidOnly] = useState(false)
  const [maxRent, setMaxRent] = useState<number | ''>('')
  const [forWhom, setForWhom] = useState<ForWhom | ''>('')
  const [communityId, setCommunityId] = useState('') // '' = all

  useEffect(() => {
    supabase
      .from('listings')
      .select('*')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data, error }) => {
        if (error) setError(errorText(error))
        setAll((data as Listing[]) ?? [])
      })
  }, [])

  const list = useMemo(
    () =>
      filterListings((all ?? []).filter((l) => !communityId || l.circle_id === communityId), {
        kind,
        query,
        field: field || undefined,
        workMode: workMode || undefined,
        paidOnly,
        maxRent: maxRent === '' ? undefined : maxRent,
        forWhom: forWhom || undefined,
      }),
    [all, kind, query, field, workMode, paidOnly, maxRent, forWhom, communityId],
  )
  const featured = (all ?? []).filter((l) => l.kind === kind && l.featured)
  const hasDemo = list.some((l) => l.is_demo)

  // old links to /opportunities?kind=to_let go to the To-let page
  if (!fixedKind && params.get('kind') === 'to_let') return <Navigate to="/to-let" replace />

  return (
    <div className="page-wide pb-6">
      <PageHeader
        title={toLet ? t('To-let') : t('Jobs')}
        subtitle={toLet ? t('Rooms and flats to let · free') : t('Jobs and internships · free')}
        action={
          <Link to={toLet ? '/opportunities/new?kind=to_let' : '/opportunities/new'} className="btn-primary">
            <Plus size={16} strokeWidth={1.75} /> {t('Post')}
          </Link>
        }
      />

      <div className="px-4 pb-2 md:px-6">
        <CommunityChips value={communityId} onChange={setCommunityId} />
      </div>

      {!toLet && (
        <div className="px-4 md:px-6">
          <GlassTabs
            aria-label={t('Kind')}
            size="lg"
            value={kind}
            onValueChange={(k) => setParams({ kind: k }, { replace: true })}
            options={tabs.map((k) => {
              const Icon = KIND_ICON[k.id]
              return { value: k.id, label: t(k.label), icon: <Icon size={15} strokeWidth={1.75} aria-hidden /> }
            })}
            className="!grid w-full grid-cols-2 !rounded-[14px] md:max-w-[420px]"
            highlightClassName="!rounded-[10px] bg-white dark:bg-white/15"
          />
        </div>
      )}

      {featured.length > 0 && (
        <section aria-label={t('Featured')} className="mt-4">
          <div className="opp-flow px-4 md:px-6">
            {featured.map((l) => (
              <Link key={l.id} to={listingPath(l)} className="opp-feature">
                <span className="flex items-center gap-1.5 text-xs font-medium text-white/85">
                  <Pin size={13} strokeWidth={2} aria-hidden /> {t('Featured')}
                  {l.is_demo && <span className="opp-demo-dark">{t('Demo')}</span>}
                </span>
                <span className="mt-auto block text-lg leading-6 font-semibold text-white">
                  {l.title}
                </span>
                <span className="mt-1 block truncate text-sm text-white/80">
                  {l.org} · {l.area}
                </span>
                <span className="mt-2 inline-block rounded-md bg-white/18 px-2.5 py-1 text-xs font-medium text-white">
                  {priceLine(l)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* search and filters */}
      <div className="mt-4 px-4 md:px-6">
        <label className="hairline flex h-11 items-center gap-2 rounded-[10px] bg-surface/80 px-3.5">
          <Search size={17} strokeWidth={1.75} className="text-ink-500" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              kind === 'to_let' ? t('Search area or title') : t('Search title, organisation or area')
            }
            aria-label={t('Search')}
            className="min-w-0 flex-1 bg-transparent text-[15px] text-ink-950 placeholder:text-ink-500 focus:outline-none"
          />
        </label>
        <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
          {kind === 'to_let' ? (
            <>
              <select
                value={maxRent}
                onChange={(e) => setMaxRent(e.target.value ? Number(e.target.value) : '')}
                className={selectClass}
                aria-label={t('Highest rent')}
              >
                <option value="">{t('Any rent')}</option>
                {RENTS.map((r) => (
                  <option key={r} value={r}>
                    {t('Up to ৳')}{r.toLocaleString(moneyLocale())}
                  </option>
                ))}
              </select>
              <select
                value={forWhom}
                onChange={(e) => setForWhom(e.target.value as ForWhom | '')}
                className={selectClass}
                aria-label={t('For whom')}
              >
                <option value="">{t('For anyone')}</option>
                {Object.entries(FOR_WHOM)
                  .filter(([k]) => k !== 'anyone')
                  .map(([k, v]) => (
                    <option key={k} value={k}>
                      {t('For')} {v.toLowerCase()}
                    </option>
                  ))}
              </select>
            </>
          ) : (
            <>
              <select
                value={field}
                onChange={(e) => setField(e.target.value as Field | '')}
                className={selectClass}
                aria-label={t('Field')}
              >
                <option value="">{t('All fields')}</option>
                {Object.entries(FIELDS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {t(v)}
                  </option>
                ))}
              </select>
              <select
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value as WorkMode | '')}
                className={selectClass}
                aria-label={t('Where you work')}
              >
                <option value="">{t('On-site or remote')}</option>
                {Object.entries(WORK_MODES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {t(v)}
                  </option>
                ))}
              </select>
              <button
                onClick={() => setPaidOnly(!paidOnly)}
                aria-pressed={paidOnly}
                className={`h-11 shrink-0 rounded-[10px] px-3.5 text-sm font-medium transition-colors ${
                  paidOnly ? 'bg-accent text-on-accent' : 'hairline bg-surface/80 text-ink-900'
                }`}
              >
                {t('Paid only')}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] content-start gap-2.5 px-4 md:px-6 lg:grid-cols-2 2xl:grid-cols-3 [&>:not(a)]:col-span-full">
        {error && <Notice>{error}</Notice>}
        {hasDemo && (
          <p className="text-xs leading-5 text-ink-500">
            {t('Listings marked')} <span className="opp-demo">{t('Demo')}</span> {t('are examples with made-up organisations, to show how it works. Real ones appear as members post them.')}
          </p>
        )}
        {all === null ? (
          <Spinner />
        ) : list.length === 0 ? (
          <EmptyState title={t('Nothing matches yet')}>
            {t('Try fewer filters, or post one yourself. It’s free.')}
          </EmptyState>
        ) : (
          list.map((l) => <ListingRow key={l.id} l={l} />)
        )}
      </div>
    </div>
  )
}

function ListingRow({ l }: { l: Listing }) {
  const Icon = KIND_ICON[l.kind]
  const details =
    l.kind === 'to_let'
      ? [l.for_whom && t(`For ${FOR_WHOM[l.for_whom].toLowerCase()}`)]
      : [l.work_mode && t(WORK_MODES[l.work_mode]), l.field && t(FIELDS[l.field])]
  return (
    <Link
      to={listingPath(l)}
      className="glass-lite flex gap-3 rounded-2xl p-4 transition-colors hover:bg-surface"
    >
      {l.photos?.length ? (
        // a room with photos shows the first one
        <img
          src={photoUrl(l.photos[0])}
          alt=""
          loading="lazy"
          className="size-16 shrink-0 rounded-[12px] bg-ink-100 object-cover"
        />
      ) : (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-accent-tint text-accent-strong">
          <Icon size={18} strokeWidth={1.5} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-xs text-ink-500">
          <span className="truncate">{l.org}</span>
          {l.is_demo && <span className="opp-demo">{t('Demo')}</span>}
          <CommunityTag id={l.circle_id} />
        </span>
        <span className="mt-0.5 block text-[15px] leading-5 font-medium text-ink-950">
          {l.title}
        </span>
        <span className="mt-1 block truncate text-xs text-ink-500">
          {[l.area, ...details].filter(Boolean).join(' · ')}
        </span>
        <span className="mt-1.5 block text-sm font-semibold text-accent-strong">
          {priceLine(l)}
        </span>
      </span>
    </Link>
  )
}
