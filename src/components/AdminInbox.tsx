// Admin panel > Inbox: messages from deactivated people (appeals), attempts to misuse Haatmilao AI
// (flags), and contact-form messages. Every list comes from admin-only database functions.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Bot, Mail, MessageSquareWarning, PackageX, RotateCw } from 'lucide-react'
import { relayPhotoUrl } from '../lib/relayPhoto'
import { supabase } from '../lib/supabase'
import { timeAgo } from '../lib/format'
import { accountAction } from '../lib/adminApi'
import { Button, Card, EmptyState, Spinner } from './ui'
import { t } from '../lib/i18n'

interface Appeal { id: string; user_id: string; full_name: string; message: string; status: string; created_at: string; still_deactivated: boolean }
interface Flag { id: string; user_id: string | null; full_name: string | null; kind: string; excerpt: string; status: string; created_at: string; flags_this_week: number }
interface Dispute { id: string; post_id: string; title: string; item_note: string; item_photo: string | null; reporter_name: string | null; suspect_id: string | null; suspect_name: string | null; note: string; status: string; created_at: string }
interface DeadJob { id: string; kind: string; tries: number; last_error: string | null; dead_at: string }
interface Contact { id: string; name: string; email: string; topic: string; message: string; status: string; created_at: string }

const FLAG_LABEL: Record<string, string> = {
  prompt_injection: 'Tried to override the AI\'s rules',
  off_topic: 'Kept asking about other things',
  abuse: 'Abusive words',
  flood: 'Too many messages',
}

export function AdminInbox() {
  const [appeals, setAppeals] = useState<Appeal[] | null>(null)
  const [flags, setFlags] = useState<Flag[] | null>(null)
  const [contact, setContact] = useState<Contact[] | null>(null)
  const [disputes, setDisputes] = useState<Dispute[] | null>(null)
  const [dead, setDead] = useState<DeadJob[]>([])
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    const [a, f, c, d, j] = await Promise.all([
      supabase.rpc('admin_appeals'),
      supabase.rpc('admin_ai_flags'),
      supabase.from('contact_messages').select('id, name, email, topic, message, status, created_at')
        .order('created_at', { ascending: false }).limit(50),
      supabase.rpc('admin_relay_disputes'),
      supabase.rpc('admin_dead_jobs'),
    ])
    setDisputes((d.data as Dispute[]) ?? [])
    setDead((j.data as DeadJob[]) ?? [])
    setAppeals((a.data as Appeal[]) ?? [])
    setFlags((f.data as Flag[]) ?? [])
    setContact((c.data as Contact[]) ?? [])
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const act = async (id: string, work: () => Promise<unknown>) => {
    setBusy(id)
    await work()
    setBusy('')
    void load()
  }

  if (!appeals || !flags || !contact || !disputes) return <Spinner />

  return (
    <div className="space-y-6">
      {dead.length > 0 && (
        <section>
          <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-medium text-ink-700">
            <RotateCw size={15} strokeWidth={1.8} aria-hidden /> {t('Jobs that failed')}
          </h2>
          <p className="mb-2 px-1 text-sm text-ink-700">{t('Notifications and checks that did not work after six tries.')}</p>
          <div className="space-y-2">
            {dead.map((j) => (
              <Card key={j.id} className="p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-ink-950">{j.kind === 'push' ? t('Notification') : j.kind === 'file' ? t('Check of new files') : t('AI check of a post')}</span>
                  <span className="text-xs text-ink-700">{timeAgo(j.dead_at)}</span>
                </div>
                <p className="mt-1 break-words text-sm text-ink-700">{j.last_error}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button kind="secondary" busy={busy === j.id} onClick={() => act(j.id, () => Promise.resolve(supabase.rpc('admin_dead_job', { p_id: j.id, p_action: 'delete' })))}>{t('Delete')}</Button>
                  <Button busy={busy === j.id} onClick={() => act(j.id, () => Promise.resolve(supabase.rpc('admin_dead_job', { p_id: j.id, p_action: 'retry' })))}>{t('Try again')}</Button>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-medium text-ink-500">
          <PackageX size={15} strokeWidth={1.8} aria-hidden /> {t('Relay disputes')}
        </h2>
        {disputes.length === 0 ? (
          <EmptyState title={t('No disputes')} />
        ) : (
          <div className="space-y-2">
            {disputes.map((d) => (
              <Card key={d.id} className={`p-4 ${d.status === 'open' ? 'ring-1 ring-urgent/40' : 'opacity-70'}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <Link to={`/post/${d.post_id}`} className="font-medium text-ink-950 hover:underline">{d.title}</Link>
                  <span className="text-xs text-ink-500">{timeAgo(d.created_at)}</span>
                </div>
                <p className="text-xs text-ink-500">{t('Item:')} {d.item_note} {t('· reported by')} {d.reporter_name ?? t('someone')}{d.suspect_name ? t(' · holder: {suspect_name}', { suspect_name: d.suspect_name }) : ''}</p>
                {d.note && <p className="mt-1.5 whitespace-pre-line text-base leading-6 text-ink-900">{t(d.note)}</p>}
                {d.item_photo && <DisputePhoto path={d.item_photo} />}
                {d.status === 'open' ? (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button kind="secondary" busy={busy === d.id} onClick={() => act(d.id, () => Promise.resolve(supabase.rpc('admin_resolve_dispute', { p_id: d.id, p_action: 'dismiss' })))}>{t('Dismiss')}</Button>
                    <Button kind="danger" busy={busy === d.id} onClick={() => act(d.id, () => Promise.resolve(supabase.rpc('admin_resolve_dispute', { p_id: d.id, p_action: 'confirm' })))}>{t('Confirm and cancel')}</Button>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-ink-500">{d.status === 'confirmed' ? t('Confirmed') : t('Dismissed')}</p>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-medium text-ink-500">
          <MessageSquareWarning size={15} strokeWidth={1.8} aria-hidden /> {t('Messages from deactivated people')}
        </h2>
        {appeals.length === 0 ? (
          <EmptyState title={t('No messages')} />
        ) : (
          <div className="space-y-2">
            {appeals.map((a) => (
              <Card key={a.id} className={`p-4 ${a.status === 'open' ? 'ring-1 ring-accent-strong/40' : ''}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <Link to={`/admin/user/${a.user_id}`} className="font-medium text-ink-950 hover:underline">{a.full_name}</Link>
                  <span className="text-xs text-ink-500">{timeAgo(a.created_at)}</span>
                </div>
                <p className="mt-1.5 whitespace-pre-line text-base leading-6 text-ink-900">{a.message}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {a.still_deactivated ? (
                    <Button busy={busy === a.id} onClick={() => act(a.id, async () => {
                      await accountAction(a.user_id, 'reactivate')
                      await supabase.rpc('admin_mark_appeal', { p_id: a.id })
                    })}>{t('Reactivate')}</Button>
                  ) : (
                    <span className="self-center text-sm text-accent-strong">{t('Active again')}</span>
                  )}
                  {a.status === 'open' && (
                    <Button kind="secondary" disabled={busy === a.id} onClick={() => act(a.id, () => Promise.resolve(supabase.rpc('admin_mark_appeal', { p_id: a.id })))}>
                      {t('Mark read')}
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-medium text-ink-500">
          <Bot size={15} strokeWidth={1.8} aria-hidden /> {t('Haatmilao AI misuse')}
        </h2>
        {flags.length === 0 ? (
          <EmptyState title={t('Nothing flagged')} />
        ) : (
          <div className="space-y-2">
            {flags.map((f) => (
              <Card key={f.id} className={`p-4 ${f.status === 'open' ? 'ring-1 ring-urgent/40' : 'opacity-70'}`}>
                <div className="flex items-baseline justify-between gap-2">
                  {f.user_id ? (
                    <Link to={`/admin/user/${f.user_id}`} className="font-medium text-ink-950 hover:underline">{f.full_name}</Link>
                  ) : <span className="text-ink-500">{t('Deleted account')}</span>}
                  <span className="text-xs text-ink-500">{timeAgo(f.created_at)}</span>
                </div>
                <p className="mt-1 text-sm font-medium text-urgent">{FLAG_LABEL[f.kind] ?? f.kind}</p>
                {f.excerpt && <p className="mt-1 rounded-[10px] bg-ink-100/60 px-3 py-2 font-mono text-sm leading-5 text-ink-900">{f.excerpt}</p>}
                <p className="mt-1 text-xs text-ink-500">{f.flags_this_week} {f.flags_this_week === 1 ? t('flag') : t('flags')} {t('in the last 7 days')}</p>
                {f.status === 'open' && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button kind="secondary" disabled={busy === f.id} onClick={() => act(f.id, () => Promise.resolve(supabase.rpc('admin_handle_ai_flag', { p_id: f.id, p_status: 'dismissed' })))}>
                      {t('Dismiss')}
                    </Button>
                    {f.user_id && (
                      <Button kind="danger" busy={busy === f.id} onClick={() => act(f.id, async () => {
                        await accountAction(f.user_id!, 'deactivate', 'Misused Haatmilao AI')
                        await supabase.rpc('admin_handle_ai_flag', { p_id: f.id, p_status: 'actioned' })
                      })}>{t('Deactivate')}</Button>
                    )}
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-medium text-ink-500">
          <Mail size={15} strokeWidth={1.8} aria-hidden /> {t('Contact form')}
        </h2>
        {contact.length === 0 ? (
          <EmptyState title={t('No messages')} />
        ) : (
          <div className="space-y-2">
            {contact.map((c) => (
              <Card key={c.id} className={`p-4 ${c.status === 'open' ? 'ring-1 ring-accent-strong/40' : 'opacity-70'}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-ink-950">{c.name}</span>
                  <span className="text-xs text-ink-500">{timeAgo(c.created_at)}</span>
                </div>
                <p className="text-xs text-ink-500">{c.topic} · {c.email}</p>
                <p className="mt-1.5 whitespace-pre-line text-base leading-6 text-ink-900">{c.message}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <a className="btn-glass h-11 rounded-[12px] text-sm" href={`mailto:${c.email}?subject=${encodeURIComponent('Re: your message to Haatmilao')}`}>{t('Reply by email')}</a>
                  {c.status === 'open' && (
                    <Button kind="secondary" disabled={busy === c.id} onClick={() => act(c.id, () => Promise.resolve(supabase.rpc('admin_contact_done', { p_id: c.id })))}>
                      {t('Done')}
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

// The item photo of a disputed relay (admins can open it; the bucket is private)
function DisputePhoto({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void relayPhotoUrl(path).then((u) => live && setUrl(u))
    return () => {
      live = false
    }
  }, [path])
  return url ? <img src={url} alt={t('The item')} className="mt-2 h-28 rounded-[10px] object-cover" /> : null
}
