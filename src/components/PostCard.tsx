import { Link } from 'react-router'
import { CATEGORIES } from '../lib/categories'
import { formatDistance } from '../lib/geo'
import { timeAgo } from '../lib/format'
import type { Post } from '../types'
import { RouteLine } from './RouteLine'
import { t } from '../lib/i18n'

// One request in a list. Shows category, title, place, credits and, when known,
// how far it is or how soon it lies on the viewer's way.
export function PostCard({
  post,
  distance,
  onTheWay,
  tag,
}: {
  post: Post
  distance?: number
  onTheWay?: { eta: number }
  tag?: string // a small note in the top line, e.g. "Outside your communities" (Quick scan)
}) {
  const cat = CATEGORIES[post.category]
  const Icon = cat.icon
  const urgent = post.urgency === 'high'
  return (
    <Link
      to={`/post/${post.id}`}
      className="glass-lite flex gap-3 rounded-2xl p-3 transition-colors hover:bg-surface"
    >
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-[10px] ${urgent ? 'bg-urgent-tint text-urgent' : 'bg-ink-100 text-ink-700'}`}
      >
        <Icon size={18} strokeWidth={1.5} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-xs text-ink-500">
          <span className="truncate">{t(cat.label)}</span>
          {post.type === 'offer' && <span className="text-accent-strong">{t('Offer')}</span>}
          {urgent && <span className="text-urgent">{t('Urgent')}</span>}
          {tag && <span className="truncate text-accent-strong">{tag}</span>}
        </span>
        <span className="mt-0.5 block text-[15px] font-medium leading-5 text-ink-950">
          {post.title}
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
          {onTheWay ? (
            <RouteLine minutes={onTheWay.eta} label={t('on your way')} />
          ) : (
            <>
              {post.place_label && <span className="truncate">{post.place_label}</span>}
              {distance !== undefined && (
                <span className="tabular-nums">{formatDistance(distance)}</span>
              )}
            </>
          )}
          <span>{timeAgo(post.created_at)}</span>
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-[15px] font-medium tabular-nums text-ink-950">
          +{post.credits}
        </span>
        <span className="block text-[12px] text-ink-500">
          {t('Shabash points')}
        </span>
      </span>
    </Link>
  )
}
