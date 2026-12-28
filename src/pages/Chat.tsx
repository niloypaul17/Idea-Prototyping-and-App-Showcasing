// A private chat between two people who shook hands (/messages/:id). It is the event chat (TourChat) with a
// smaller frame: who it is, calls, and a panel with mute, search, files and theme. Everything in it is
// end-to-end encrypted; the database lets only these two in and stops writing when the handshake is removed.
import { ErrorBoundary } from '../components/ErrorBoundary'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, Check, ChevronRight, FolderOpen, Info, Palette, Phone, Pin, Search, ShieldCheck, User, Video, X } from 'lucide-react'
import { CallScreen } from '../components/tour/CallScreen'
import { LookPanel } from '../components/tour/LookPanel'
import { MuteRow } from '../components/tour/MuteRow'
import { TourChat, useTourLock } from '../components/tour/TourChat'
import { TourFiles } from '../components/tour/TourFiles'
import { useSafetyCodes } from '../components/tour/useSafetyCodes'
import { Avatar, Button, EmptyState, LoadFailed, Spinner } from '../components/ui'
import { useSession } from '../hooks/useSession'
import type { CallKind } from '../lib/call'
import { useGoUp } from '../lib/trail'
import { myChats, useChatsChanged } from '../lib/chats'
import { badId, errorText, supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import type { Tour, TourMember } from '../types'

const TITLES: Record<string, string> = { settings: 'About this chat', files: 'Files', look: 'Theme and emoji' }

export default function Chat() {
  const { id = '' } = useParams()
  const me = useSession().session?.user.id ?? ''
  const up = useGoUp()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab')
  const [chat, setChat] = useState<Tour | null | undefined>(undefined)
  const [members, setMembers] = useState<TourMember[]>([])
  const [canWrite, setCanWrite] = useState(true)
  const [call, setCall] = useState<{ kind: CallKind; joining: boolean } | null>(null)
  const [ended, setEnded] = useState(false)
  const [toast, setToast] = useState('')
  const callRef = useRef<((k: CallKind) => void) | null>(null)
  const open = (p: string | null) => setParams(p && p !== 'chat' ? { tab: p } : {}, { replace: Boolean(tab) })

  const [failed, setFailed] = useState('')
  const load = useCallback(() => {
    setFailed('')
    void Promise.all([
      supabase.from('tours').select('*').eq('id', id).maybeSingle(),
      supabase.from('tour_members').select('*, profiles(full_name, avatar)').eq('tour_id', id),
    ]).then(([c, m]) => {
      const e = c.error ?? m.error
      if (e && !badId(e)) return setFailed(errorText(e))
      setMembers((m.data as TourMember[]) ?? [])
      setChat((c.data as Tour) ?? null)
    })
  }, [id])
  useEffect(() => {
    load()
    // the theme or the one-tap emoji changed on the other phone
    const ch = supabase
      .channel(`tour-row:${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tours', filter: `id=eq.${id}` }, (p) => setChat((c) => (c ? { ...c, ...(p.new as Partial<Tour>) } : c)))
      .subscribe()
    return () => void supabase.removeChannel(ch)
  }, [id])
  const askOpen = useCallback(() => void myChats(id).then((r) => setCanWrite(r[0]?.can_write ?? true), () => {}), [id])
  useEffect(askOpen, [askOpen])
  useChatsChanged(askOpen)

  const { lock, error: lockError, tick } = useTourLock(id, me, members.length)
  const other = members.find((m) => m.user_id !== me)
  const name = other?.profiles?.full_name ?? t('Someone who left')
  const names = useMemo(() => Object.fromEntries(members.map((m) => [m.user_id, m.profiles?.full_name ?? t('Someone')])), [members])
  const codes = useSafetyCodes(members.map((m) => m.user_id))

  // answered on the "is calling you" screen: go straight into the call
  const answer = params.get('call')
  useEffect(() => {
    if (!answer || !lock?.version) return
    setCall({ kind: answer === 'video' ? 'video' : 'audio', joining: true })
    setParams({}, { replace: true })
  }, [answer, lock, setParams])

  useEffect(() => {
    if (!toast) return
    const x = window.setTimeout(() => setToast(''), 2500)
    return () => window.clearTimeout(x)
  }, [toast])

  if (chat === undefined) return (
      <div className="chat-screen">
        <div className="chat-main">
          <header className="chat-head">
            <button type="button" className="chat-head-btn" aria-label={t('Back to messages')} onClick={up}><ArrowLeft size={22} strokeWidth={2} /></button>
            <span className="skeleton size-9 rounded-full" />
            <span className="skeleton ml-2 h-4 w-32 rounded-lg" />
          </header>
          <div className="p-4">{failed ? <LoadFailed error={failed} again={load} /> : <Spinner shape="chat" rows={7} />}</div>
        </div>
      </div>
    )
  if (chat === null)
    return (
      <div className="mx-auto max-w-[620px] p-4">
        <EmptyState title={t('Chat not found')}>{t('Only the two people in a private chat can open it.')}</EmptyState>
        <Button kind="quiet" className="mt-4" onClick={up}>{t('Back to messages')}</Button>
      </div>
    )
  if (chat.event_type !== 'direct') return <Navigate to={`/events/${id}`} replace />

  const canCall = Boolean(lock?.version) && canWrite && !call
  const start = (k: CallKind) => (setEnded(false), callRef.current?.(k))
  const rows = [
    { id: 'search', label: t('Search in this chat'), icon: Search },
    { id: 'pinned', label: t('Pinned messages'), icon: Pin },
    { id: 'files', label: t('Files, photos and voice notes'), icon: FolderOpen },
    { id: 'look', label: t('Theme and one-tap emoji'), icon: Palette },
  ]
  return (
    <div className="chat-screen">
      <div className="chat-main">
        <header className="chat-head">
          <button type="button" className="chat-head-btn" aria-label={t('Back to messages')} onClick={up}>
            <ArrowLeft size={22} strokeWidth={2} />
          </button>
          <button type="button" className="chat-head-title" onClick={() => open('settings')} aria-label={t('About this chat')}>
            <Avatar name={name} photo={other?.profiles?.avatar} size={38} />
            <span className="min-w-0">
              <span className="block truncate text-base font-semibold leading-5 text-ink-950">{name}</span>
              <span className="block truncate text-xs leading-4 text-ink-700">{t('Private chat')}</span>
            </span>
          </button>
          <button type="button" className="chat-head-btn" aria-label={t('Voice call')} disabled={!canCall} onClick={() => start('audio')}><Phone size={21} strokeWidth={1.9} /></button>
          <button type="button" className="chat-head-btn" aria-label={t('Video call')} disabled={!canCall} onClick={() => start('video')}><Video size={23} strokeWidth={1.9} /></button>
          <button type="button" className={`chat-head-btn ${tab === 'settings' ? 'is-on' : ''}`} aria-label={t('About this chat')} onClick={() => open(tab === 'settings' ? null : 'settings')}><Info size={21} strokeWidth={1.9} /></button>
        </header>
        <ErrorBoundary part="chat"><TourChat
          tour={chat} members={members} me={me} role="member" lock={lock} lockError={lockError} keysTick={tick}
          pinnedOpen={tab === 'pinned'} searchOpen={tab === 'search'} canWrite={canWrite}
          onOpen={open} onTray={() => {}} onCall={(kind, joining) => setCall({ kind, joining })} callRef={callRef} onCallEnded={() => setEnded(true)}
        /></ErrorBoundary>
      </div>

      {tab && tab in TITLES && (
        <aside className="chat-panel" aria-label={t(TITLES[tab])}>
          <header className="chat-panel-head">
            <button type="button" className="chat-head-btn" aria-label={t('Back')} onClick={() => open(tab === 'settings' ? null : 'settings')}><ArrowLeft size={22} strokeWidth={2} /></button>
            <h2 className="min-w-0 flex-1 truncate text-base font-semibold text-ink-950">{t(TITLES[tab])}</h2>
            <button type="button" className="chat-head-btn hidden lg:flex" aria-label={t('Close')} onClick={() => open(null)}><X size={20} /></button>
          </header>
          <div className="chat-panel-body">
            {tab === 'files' && <TourFiles tourId={id} lock={lock} />}
            {tab === 'look' && <LookPanel tour={chat} lock={lock} onSaved={(x) => setChat({ ...chat, ...x })} />}
            {tab === 'settings' && (
              <div className="space-y-4">
                <div className="flex flex-col items-center text-center">
                  <Avatar name={name} photo={other?.profiles?.avatar} size={84} />
                  <h3 className="mt-4 text-lg font-semibold leading-7 text-ink-950">{name}</h3>
                  {other && <Link to={`/u/${other.user_id}`} className="btn-glass mt-2 flex h-11 gap-2 px-4 text-sm"><User size={17} aria-hidden /> {t('Open profile')}</Link>}
                </div>
                <MuteRow id={id} />
                <ul className="chat-setting-list">
                  {rows.map(({ id: to, label, icon: Icon }) => (
                    <li key={to}>
                      <button type="button" onClick={() => open(to)}>
                        <span className="chat-setting-ico"><Icon size={18} strokeWidth={1.9} aria-hidden /></span>
                        <span className="min-w-0 flex-1 text-left">{label}</span>
                        <ChevronRight size={17} className="text-ink-500" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
                <section className="rounded-2xl border border-ink-100 bg-surface p-4">
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-ink-950"><ShieldCheck size={17} className="text-accent-strong" aria-hidden /> {t('Safety codes')}</h4>
                  <dl className="mt-2 space-y-1 text-sm text-ink-700">
                    {members.map((m) => codes[m.user_id] && (
                      <div key={m.user_id} className="flex justify-between gap-2"><dt className="truncate">{m.user_id === me ? t('You') : name}</dt><dd className="font-mono tabular-nums text-ink-950">{codes[m.user_id]}</dd></div>
                    ))}
                  </dl>
                  <p className="mt-2 text-xs leading-5 text-ink-700">{t('Meeting in person? If the codes on both phones match, nobody else can be listening.')}</p>
                </section>
                <p className="px-1 text-xs leading-5 text-ink-700">{t('To stop messages from this person, remove the handshake or block them on their profile. Old messages stay readable for both of you.')}</p>
              </div>
            )}
          </div>
        </aside>
      )}

      {toast && <p className="chat-toast" role="status"><Check size={15} aria-hidden /> {toast}</p>}
      {call && lock && (
        <CallScreen tourId={id} title={name} photo={other?.profiles?.avatar} direct ended={ended} me={me} lock={lock} kind={call.kind} joining={call.joining} names={names}
          onEnd={(note) => {
            setCall(null)
            setEnded(false)
            if (note) setToast(note)
          }} />
      )}
    </div>
  )
}
