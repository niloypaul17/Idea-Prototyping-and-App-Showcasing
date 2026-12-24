// Quick scan: open requests near where you are right now, from your circles and from any circle whose
// author chose "also show to people nearby" (urgent / blood asks do by default). Help someone, or ask
// for help, wherever you are. The database decides what you may see (quick_scan, migration
// 20261205100000_quick_scan.sql); this page sorts by distance, urgent first.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { LocateFixed, Plus } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { useLocation } from '../hooks/useLocation'
import { distanceM } from '../lib/geo'
import { PostCard } from '../components/PostCard'
import { Card, Notice, PageHeader, Spinner } from '../components/ui'
import type { Post } from '../types'
import { num, t } from '../lib/i18n'

const RADII = [500, 1000, 2000, 5000] // metres
const radiusLabel = (m: number) => (m < 1000 ? `${num(m)} ${t('m')}` : `${num(m / 1000)} ${t('km')}`)

export default function Scan() {
  const { circles } = useSession()
  const { position, error: locError } = useLocation(false)
  const [radius, setRadius] = useState(2000)
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [error, setError] = useState('')

  // scan again when the distance changes or you move about 100 m
  const lat = position ? Math.round(position.lat * 1000) / 1000 : null
  const lng = position ? Math.round(position.lng * 1000) / 1000 : null
  useEffect(() => {
    if (lat == null || lng == null) return
    let alive = true
    supabase
      .rpc('quick_scan', { p_lat: lat, p_lng: lng, p_radius_m: radius })
      .then(({ data, error }) => {
        if (!alive) return
        setError(error ? errorText(error) : '')
        setPosts((data as Post[]) ?? [])
      })
    return () => {
      alive = false
    }
  }, [lat, lng, radius])

  const mine = useMemo(() => new Set(circles.map((c) => c.id)), [circles])
  const rows = useMemo(() => {
    if (!posts || !position) return []
    return posts
      .map((post) => ({
        post,
        distance: distanceM(position, { lat: post.approx_lat, lng: post.approx_lng }),
      }))
      .filter((r) => r.distance <= radius)
      .sort(
        (a, b) =>
          Number(b.post.urgency === 'high') - Number(a.post.urgency === 'high') ||
          a.distance - b.distance,
      )
  }, [posts, position, radius])

  return (
    <div className="page-wide md:pt-4">
      <PageHeader title={t('Quick scan')} subtitle={t('Help or get help right where you are')} />
      <div className="rise-in space-y-4 px-4 pb-8 md:px-6">
        {/* how far to look */}
        <div className="grid grid-cols-4 gap-1 rounded-[12px] bg-ink-100/70 p-1" role="radiogroup">
          {RADII.map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={radius === m}
              onClick={() => setRadius(m)}
              className={`h-11 rounded-[8px] text-sm font-medium transition-colors ${
                radius === m ? 'bg-surface text-ink-950 shadow-sm' : 'text-ink-500'
              }`}
            >
              {radiusLabel(m)}
            </button>
          ))}
        </div>

        {!position ? (
          locError ? (
            <Notice>
              {locError}{t('. Quick scan needs your location: allow it for this site in your browser, then come back.')}
            </Notice>
          ) : (
            <Card className="flex items-center gap-3 p-4 text-sm text-ink-500">
              <LocateFixed
                size={18}
                strokeWidth={1.6}
                className="animate-pulse text-accent-strong"
              />
              {t('Finding where you are…')}
            </Card>
          )
        ) : posts === null ? (
          <Spinner label={t('Scanning nearby')} />
        ) : (
          <>
            {error && <Notice>{error}</Notice>}
            <p className="px-1 text-sm text-ink-500">
              {rows.length === 0
                ? t('Nothing open within {v1}.', { v1: radiusLabel(radius) })
                : t('{length} open within {v2}, nearest first (urgent on top).', { length: rows.length, v2: radiusLabel(radius) })}
            </p>
            <div className="space-y-2.5">
              {rows.map(({ post, distance }) => (
                <PostCard
                  key={post.id}
                  post={post}
                  distance={distance}
                  tag={mine.has(post.circle_id) ? undefined : 'Outside your communities'}
                />
              ))}
            </div>
          </>
        )}

        <Card className="flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium text-ink-950">{t('Need help here?')}</p>
            <p className="text-xs leading-5 text-ink-500">
              {t('Ask, and switch on “Also show to people nearby” so anyone close can help.')}
            </p>
          </div>
          <Link to="/new" className="btn-primary h-11 shrink-0 px-4 text-sm">
            <Plus size={16} strokeWidth={1.75} />
            {t('Ask')}
          </Link>
        </Card>
      </div>
    </div>
  )
}
