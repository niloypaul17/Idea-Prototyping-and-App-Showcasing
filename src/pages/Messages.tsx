// Messages: my private chats and event chats, newest first, with what is unread. Swipe a row left (or press "…")
// to mute or archive it. An archived chat comes back by itself when something new arrives.
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Archive, ArchiveRestore, Bell, BellOff, PenLine } from 'lucide-react'
import { Avatar, Button, EmptyState, Notice, PageHeader, Spinner, LoadFailed } from '../components/ui'
import { EventBadge } from '../components/EventBadge'
import { foldAway } from '../components/Motion'
import { RecoveryCard } from '../components/RecoveryCard'
import { Sheet } from '../components/Sheet'
import { SwipeRow } from '../components/SwipeRow'
import { chatLink, chatName, lastLine, myChats, openDirect, setChatPrefs, useChatsChanged, type ChatRow } from '../lib/chats'
import { errorText, supabase } from '../lib/supabase'
import { timeAgo } from '../lib/format'
import { num, t } from '../lib/i18n'

export default function Messages() {
  const [chats, setChats] = useState<ChatRow[] | null>(null)
  const [error, setError] = useState('')
  const [old, setOld] = useState(false) // the archived ones
  const [writing, setWriting] = useState(false)
  const load = useCallback(() => void myChats().then((r) => (setChats(r), setError('')), (e) => (setChats((c) => c ?? []), setError(errorText(e)))), [])
  useEffect(load, [load])
  useChatsChanged(load)

  const change = (c: ChatRow, p: { muted?: boolean; archived?: boolean }) => setChatPrefs(c.id, p).catch((e) => setError(errorText(e)))
  const archived = (chats ?? []).filter((c) => c.archived).length
  const shown = (chats ?? []).filter((c) => c.archived === (old && archived > 0))

  return (
    <div className="page-wide pb-8">
      <PageHeader title={t('Messages')} subtitle={t('Private chats with people you shook hands with, and your event chats.')} />
      <div className="mx-auto max-w-[760px] space-y-3 px-4 md:px-6">
        <Button className="w-full" onClick={() => setWriting(true)}><PenLine size={18} aria-hidden /> {t('New message')}</Button>
        {error && <LoadFailed error={error} again={load} />}
        {chats && chats.length > 0 && <RecoveryCard quiet />}
        {!chats ? <Spinner /> : shown.length === 0 ? (
          <EmptyState title={t('No chats yet')}>{t('Shake hands with someone in your community, then write to them here.')}</EmptyState>
        ) : (
          <ul className="space-y-2">
            {shown.map((c) => {
              const name = chatName(c)
              return (
                <li key={c.id}>
                  <SwipeRow label={name} actions={[
                    { label: c.muted ? t('Unmute') : t('Mute'), icon: c.muted ? Bell : BellOff, run: () => void change(c, { muted: !c.muted }) },
                    { label: c.archived ? t('Bring back') : t('Archive'), icon: c.archived ? ArchiveRestore : Archive, run: (row) => void foldAway(row).then(() => change(c, { archived: !c.archived })) },
                  ]}>
                    <Link to={chatLink(c)} className="flex min-h-[68px] items-center gap-3 p-3 pr-1">
                      {c.event_type === 'direct' ? <Avatar name={name} photo={c.other_avatar} size={46} /> : <EventBadge type={c.event_type} />}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className={`truncate text-[16px] text-ink-950 ${c.unread ? 'font-semibold' : 'font-medium'}`}>{name}</span>
                          {c.muted && <BellOff size={14} className="shrink-0 text-ink-500" aria-label={t('Muted')} />}
                        </span>
                        <span className={`block truncate text-[14px] ${c.unread ? 'font-medium text-ink-950' : 'text-ink-700'}`}>{lastLine(c)} · {timeAgo(c.last_at)}</span>
                      </span>
                      {c.unread > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-urgent px-1.5 text-[13px] font-semibold text-white tabular-nums" aria-label={t('{n} unread', { n: c.unread })}>{c.unread > 99 ? num('99+') : num(c.unread)}</span>}
                    </Link>
                  </SwipeRow>
                </li>
              )
            })}
          </ul>
        )}
        {archived > 0 && (
          <button type="button" className="btn-glass h-11 w-full gap-2 text-[15px]" onClick={() => setOld(!old)}>
            <Archive size={17} aria-hidden /> {old ? t('Back to my chats') : t('Archived chats ({n})', { n: archived })}
          </button>
        )}
      </div>
      {writing && <PickPerson onClose={() => setWriting(false)} />}
    </div>
  )
}

type Friend = { id: string; full_name: string; avatar: string | null }

// everyone I shook hands with
function PickPerson({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [people, setPeople] = useState<Friend[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    void (async () => {
      const [{ data: links }, { data: auth }] = await Promise.all([supabase.from('handshake_links').select('a_id, b_id').eq('status', 'accepted'), supabase.auth.getSession()])
      const me = auth.session?.user.id
      const ids = (links ?? []).map((l) => (l.a_id === me ? l.b_id : l.a_id) as string)
      const { data } = ids.length ? await supabase.from('profiles').select('id, full_name, avatar').in('id', ids).order('full_name') : { data: [] }
      setPeople((data ?? []) as Friend[])
    })()
  }, [])
  return (
    <Sheet title={t('New message')} subtitle={t('You can write to people you shook hands with.')} onClose={onClose}>
      {error && <Notice>{error}</Notice>}
      {!people ? <Spinner /> : people.length === 0 ? (
        <EmptyState title={t('No handshakes yet')}>{t('Find someone in your community and shake hands first.')}</EmptyState>
      ) : (
        <ul className="chat-menu">
          {people.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => void openDirect(p.id).then((id) => navigate(`/messages/${id}`), (e) => setError(errorText(e)))}>
                <Avatar name={p.full_name} photo={p.avatar} size={34} /> <span className="truncate">{p.full_name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Link to="/people" className="btn-glass mt-3 flex h-11 w-full text-[15px]">{t('Find people')}</Link>
    </Sheet>
  )
}
