// Notifications: mentions and @everyone in tour chats, tour news and admin notes. Opening the page
// marks them read. Phones and browsers also get them as push notifications (Settings > Notifications).
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { AtSign, Bell, Megaphone, MessageCircle, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { timeAgo } from '../lib/format'
import { EmptyState, PageHeader, Spinner } from '../components/ui'
import { PushToggle } from '../components/PushToggle'

interface Note {
  id: string
  kind: 'mention' | 'everyone' | 'tour' | 'admin' | 'enquiry' | 'feed_comment' | 'people'
  title: string
  body: string
  link: string
  read_at: string | null
  created_at: string
}

const ICON = { mention: AtSign, everyone: Users, tour: Megaphone, admin: Bell, enquiry: MessageCircle, feed_comment: MessageCircle, people: Users }

export default function Notifications() {
  const [notes, setNotes] = useState<Note[] | null>(null)

  useEffect(() => {
    void supabase
      .from('notifications')
      .select('id, kind, title, body, link, read_at, created_at')
      .order('created_at', { ascending: false })
      .limit(60)
      .then(({ data }) => {
        setNotes((data as Note[]) ?? [])
        void supabase.rpc('mark_notifications_read')
      })
  }, [])

  return (
    <div className="space-y-4">
      <PageHeader title="Notifications" />
      <PushToggle />
      {notes === null ? (
        <Spinner />
      ) : notes.length === 0 ? (
        <EmptyState title="Nothing new">When someone mentions you in a tour chat, it shows here.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {notes.map((n) => {
            const Icon = ICON[n.kind]
            return (
              <li key={n.id}>
                <Link
                  to={n.link}
                  className={`glass flex gap-3 rounded-[16px] p-3.5 transition-transform active:scale-[0.99] ${n.read_at ? '' : 'ring-1 ring-accent-strong/40'}`}
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-tint text-accent-strong">
                    <Icon size={17} strokeWidth={1.8} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium leading-5 text-ink-950">{n.title}</span>
                    {n.body && <span className="mt-0.5 line-clamp-2 block text-sm leading-5 text-ink-700">{n.body}</span>}
                    <span className="mt-1 block text-xs text-ink-500">{timeAgo(n.created_at)}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
