// The glass inside SearchBox.tsx, on its own so its code loads later. It ranks and lists the results by itself.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Compass, CalendarHeart, Users, X, Zap } from 'lucide-react'
import '../lib/plainGlass'
import { GlassSearch, type GlassSearchLayer } from '@/components/liquid-glass/glass-search'
import { openAssistant } from './Assistant'
import { ACTIONS, OWN_PAGES, PARTS, SECTION_TABS, type NavRow } from './navItems'
import { Avatar } from './ui'
import { peopleRequests, searchPeople } from '../lib/people'
import { supabase } from '../lib/supabase'
import { t, useLang } from '../lib/i18n'

// the English name also finds a page while the app is in Bangla
const item = ({ to, label }: Pick<NavRow, 'to' | 'label'>) => ({ value: to, label: t(label), keywords: [label] })

/** `onClose`: the field is a box of its own (phones), so X also closes that box when nothing is typed. */
export default function SearchGlass({ arrive = false, onClose }: { arrive?: boolean; onClose?: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  const [layer, setLayer] = useState<string | null>(null)
  const [round, setRound] = useState(0) // a new round is a fresh, empty field: the kit has no way to empty it from outside
  const using = text !== '' || layer !== null
  const clear = () => {
    setText('')
    setLayer(null)
    setRound((n) => n + 1)
  }
  // a press anywhere else closes the results
  useEffect(() => {
    if (!using) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && clear()
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [using])
  const navigate = useNavigate()
  const lang = useLang()
  const [waiting, setWaiting] = useState(0) // handshake and follow requests to answer
  // opened with the search button: write at once
  useEffect(() => {
    if (arrive) document.querySelector<HTMLInputElement>('.search-over input')?.focus()
  }, [arrive])
  useEffect(() => {
    peopleRequests().then((r) => setWaiting(r.length), () => {})
  }, [])

  const layers = useMemo<GlassSearchLayer[]>(() => {
    const tabs = Object.values(SECTION_TABS).flat()
    const pages = [{ to: '/', label: 'Home' }, ...PARTS, { to: '/opportunities?kind=tuition', label: 'Tuition' }, ...OWN_PAGES, ...tabs]
    return [
      {
        value: 'people',
        label: t('People'),
        icon: <Users />,
        search: async (q) =>
          q.trim().length < 2
            ? []
            : (await searchPeople(q)).map((p) => ({
                value: `/u/${p.id}`,
                label: p.full_name,
                description: p.same_community ? t('In your community') : t('Another community'),
                icon: <Avatar name={p.full_name} photo={p.avatar} size={24} />,
              })),
      },
      {
        value: 'tours',
        label: t('Events'),
        icon: <CalendarHeart />,
        search: async (q) => {
          const { data } = await supabase.from('tours').select('id, title').neq('event_type', 'direct').ilike('title', `%${q.replace(/[%_\\]/g, '')}%`).limit(8)
          return (data ?? []).map((x) => ({ value: `/events/${x.id}`, label: x.title as string }))
        },
      },
      {
        value: 'pages',
        label: t('Pages'),
        icon: <Compass />,
        items: [
          { ...item({ to: '/people', label: 'People and requests' }), description: waiting ? t('{waiting} waiting for your answer', { waiting }) : undefined },
          ...[...new Map(pages.map((p) => [p.to, item(p)])).values()],
        ],
      },
      { value: 'do', label: t('Do'), icon: <Zap />, items: ACTIONS.map(item) },
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps -- t() reads the language
  }, [waiting, lang])

  return (
    <div ref={box} className="search-field relative" data-x={using || onClose ? '' : undefined}>
    <GlassSearch
      key={round}
      onQueryChange={setText}
      onLayerChange={setLayer}
      label={t('Search')}
      placeholder={t('Search')}
      empty={t('Nothing found')}
      layers={layers}
      limit={8}
      arrive={arrive && round === 0}
      className="w-full"
      onAction={(chosen) => {
        if (chosen.value === '#ai') openAssistant()
        else void navigate(chosen.value)
      }}
    />
    {(using || onClose) && (
      <button
        type="button"
        aria-label={using ? t('Clear search') : t('Close search')}
        onClick={() => {
          if (!using) return onClose?.()
          clear()
          // the fresh field is there after this render
          requestAnimationFrame(() => box.current?.querySelector('input')?.focus())
        }}
        className="absolute right-0.5 top-0.5 z-30 grid size-11 place-items-center rounded-full text-ink-700 hover:text-ink-950"
      >
        <X size={19} aria-hidden />
      </button>
    )}
    </div>
  )
}
