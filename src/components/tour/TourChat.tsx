// The tour's group chat, end-to-end encrypted (src/lib/e2ee.ts): messages, photos, voice notes and
// files are locked on this phone before they leave it; only members' devices can open them.
//   @name mentions a member, @everyone tells all, @haatmilaoai asks Haatmilao AI (that one message
//   is sent to the AI to answer; its answers are marked "not encrypted"). Mentions send a notification
//   (in the app, and on the phone when notifications are on), which never contains the text.
//   Quick buttons open the plan, checklist, costs, map, files, people, or the latest ticket.
// Live through Supabase Realtime. Older messages load 60 at a time.
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import imageCompression from 'browser-image-compression'
import {
  Bot,
  CalendarDays,
  CheckSquare,
  FileText,
  ImagePlus,
  Lock,
  Map as MapIcon,
  Mic,
  Paperclip,
  Receipt,
  Send,
  Square,
  Ticket,
  Trash2,
  Users,
  Wallet,
  FolderOpen,
} from 'lucide-react'
import { supabase, errorText } from '../../lib/supabase'
import { openTour, type TourLock } from '../../lib/e2ee'
import { sendPendingPushes } from '../../lib/push'
import { pickMime } from '../../lib/voice'
import { timeAgo } from '../../lib/format'
import {
  applyMention,
  findMentions,
  handlesFor,
  mentionQuery,
  readAiMessage,
  splitMentions,
  suggestMentions,
  type TourTabId,
} from '../../lib/tourChat'
import { Avatar, Notice } from '../ui'
import type { Tour, TourMember } from '../../types'

export interface TourMessage {
  id: string
  tour_id: string
  author_id: string | null
  kind: 'text' | 'image' | 'voice' | 'file' | 'ai' | 'system'
  body: string
  file_path: string | null
  file_size: number | null
  mime: string | null
  tag: 'ticket' | null
  created_at: string
}

type Opened = { t: string; n?: string } | null | undefined // undefined = not opened yet, null = can't

const PAGE = 60
const MAX_FILE = 9.5 * 1024 * 1024
const FILE_TYPES =
  'image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain,.docx,.xlsx,.pptx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation'

/** Open a locked chat file (photo, voice note, document) and give a link this page can show. */
export async function openChatFile(lock: TourLock, m: TourMessage): Promise<string | null> {
  if (!m.file_path) return null
  const { data } = await supabase.storage.from('tour-files').download(m.file_path)
  if (!data) return null
  const plain = await lock.decryptFile(data, m.body)
  if (!plain) return null
  return URL.createObjectURL(new Blob([plain], { type: m.mime ?? 'application/octet-stream' }))
}

export function TourChat({
  tour,
  members,
  me,
  role,
  lock,
  lockError,
  keysTick,
  onTab,
}: {
  tour: Tour
  members: TourMember[]
  me: string
  role: 'owner' | 'moderator' | 'member' | undefined
  lock: TourLock | null
  lockError: string
  /** goes up after every key sync: retry what could not be opened yet */
  keysTick: number
  onTab: (t: TourTabId) => void
}) {
  const [messages, setMessages] = useState<TourMessage[]>([])
  const [more, setMore] = useState(false)
  const [opened, setOpened] = useState<Record<string, Opened>>({})
  // photo/voice links: null = opening, '' = not openable yet (no key on this device)
  const [media, setMedia] = useState<Record<string, string | null>>({})
  const [text, setText] = useState('')
  const [caret, setCaret] = useState(0)
  const [pick, setPick] = useState(0)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [ticket, setTicket] = useState(false)
  const [recording, setRecording] = useState<{ stop: () => void; started: number } | null>(null)
  const [now, setNow] = useState(Date.now())
  const box = useRef<HTMLTextAreaElement>(null)
  const photoRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const cancelled = tour.status === 'cancelled'

  const people = useMemo(
    () => members.map((m) => ({ id: m.user_id, name: m.profiles?.full_name ?? 'Member' })),
    [members],
  )
  const handles = useMemo(() => handlesFor(people), [people])
  const nameOf = (id: string | null) =>
    id === null ? 'Haatmilao AI' : id === me ? 'You' : (people.find((p) => p.id === id)?.name ?? 'Someone who left')

  // ---------- load, then live ----------
  const load = useCallback(
    async (before?: string) => {
      let q = supabase
        .from('tour_messages')
        .select('id, tour_id, author_id, kind, body, file_path, file_size, mime, tag, created_at')
        .eq('tour_id', tour.id)
        .order('created_at', { ascending: false })
        .limit(PAGE)
      if (before) q = q.lt('created_at', before)
      const { data } = await q
      const rows = ((data ?? []) as TourMessage[]).reverse()
      setMore(rows.length === PAGE)
      setMessages((m) => (before ? [...rows, ...m] : rows))
    },
    [tour.id],
  )

  useEffect(() => {
    void load()
    const ch = supabase
      .channel(`tour-chat:${tour.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'tour_messages', filter: `tour_id=eq.${tour.id}` },
        (p) => setMessages((m) => (m.some((x) => x.id === p.new.id) ? m : [...m, p.new as TourMessage])),
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'tour_messages' }, (p) =>
        setMessages((m) => m.filter((x) => x.id !== (p.old as { id: string }).id)),
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [tour.id, load])

  // open (decrypt) new messages
  useEffect(() => {
    if (!lock) return
    const todo = messages.filter((m) => m.kind !== 'ai' && m.kind !== 'system' && opened[m.id] === undefined)
    if (!todo.length) return
    let live = true
    void (async () => {
      const out: Record<string, Opened> = {}
      for (const m of todo) out[m.id] = await lock.decrypt(m.body)
      if (live) setOpened((o) => ({ ...o, ...out }))
    })()
    return () => {
      live = false
    }
  }, [messages, lock, opened])

  // a key arrived from another member's phone: try again what could not be opened
  useEffect(() => {
    const drop = <T,>(o: Record<string, T>, bad: T) =>
      Object.values(o).includes(bad) ? Object.fromEntries(Object.entries(o).filter(([, v]) => v !== bad)) : o
    setOpened((o) => drop(o, null as Opened))
    setMedia((x) => drop(x, '' as string | null))
  }, [keysTick])

  // photos and voice notes are opened as they appear
  useEffect(() => {
    if (!lock) return
    const todo = messages.filter((m) => (m.kind === 'image' || m.kind === 'voice') && media[m.id] === undefined)
    if (!todo.length) return
    setMedia((x) => ({ ...x, ...Object.fromEntries(todo.map((m) => [m.id, null])) }))
    for (const m of todo)
      void openChatFile(lock, m).then((url) => setMedia((x) => ({ ...x, [m.id]: url ?? '' })))
  }, [messages, lock, media])

  // follow new messages when I am reading the end of the chat, or when I sent it; not on the first
  // load, so the tour's header stays in view. (A block body: newer Chrome returns a Promise from
  // scrollIntoView, and an effect must return nothing.)
  const seen = useRef(0)
  useEffect(() => {
    const before = seen.current
    seen.current = messages.length
    if (!before || messages.length <= before) return
    const nearEnd = window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 500
    if (nearEnd || messages[messages.length - 1]?.author_id === me)
      endRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [messages, me])
  useEffect(() => {
    if (!recording) return
    const t = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(t)
  }, [recording])

  // ---------- mentions ----------
  const query = mentionQuery(text, caret)
  const options = query === null ? [] : suggestMentions(query, people, me)
  function choose(handle: string) {
    const r = applyMention(text, caret, handle)
    setText(r.text)
    setCaret(r.caret)
    setPick(0)
    requestAnimationFrame(() => {
      box.current?.focus()
      box.current?.setSelectionRange(r.caret, r.caret)
    })
  }
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (options.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        setPick((p) => (p + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length)
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        choose(options[pick].handle)
        return
      }
      if (e.key === 'Escape') return setCaret(-1)
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void sendText()
    }
  }

  // ---------- sending ----------
  async function post(kind: TourMessage['kind'], body: string, words: string, file?: {
    path: string
    size: number
    mime: string
  }) {
    const found = findMentions(words, handles)
    const { error } = await supabase.rpc('send_tour_message', {
      p_tour: tour.id,
      p_kind: kind,
      p_body: body,
      p_file_path: file?.path ?? null,
      p_file_size: file?.size ?? null,
      p_mime: file?.mime ?? null,
      p_tag: ticket && kind !== 'text' ? 'ticket' : null,
      p_mentions: found.ids,
      p_all: found.all,
    })
    if (error) throw error
    if (found.ids.length || found.all) sendPendingPushes()
    if (found.ai) {
      // only this message goes to the AI, sent by me, to be answered in the group
      void supabase.functions
        .invoke('ai-assistant', { body: { mode: 'tour', tour_id: tour.id, text: words } })
        .then(async ({ error: e }) => {
          if (!e) return
          const b = await (e as { context?: Response }).context?.json().catch(() => null)
          setError(b?.error ?? 'Haatmilao AI could not answer. Try again.')
        })
    }
  }

  async function sendText() {
    const words = text.trim()
    if (!words || !lock || busy) return
    setBusy('text')
    setError('')
    try {
      await post('text', await lock.encrypt({ t: words }), words)
      setText('')
      setCaret(0)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy('')
    }
  }

  async function sendFile(file: File, kind: 'image' | 'voice' | 'file') {
    if (!lock) return
    setError('')
    setBusy(kind)
    try {
      let blob: Blob = file
      let mime = file.type || 'application/octet-stream'
      if (kind === 'image' && mime !== 'image/gif') {
        // smaller photos: less mobile data, and our free storage lasts longer
        blob = await imageCompression(file, { maxSizeMB: 0.6, maxWidthOrHeight: 1600, useWebWorker: false })
        mime = 'image/jpeg'
      }
      if (blob.size > MAX_FILE) throw new Error('Files can be up to 9.5 MB.')
      const locked = await lock.encryptFile(blob)
      const path = `${tour.id}/${crypto.randomUUID()}.bin`
      const up = await supabase.storage
        .from('tour-files')
        .upload(path, locked, { contentType: 'application/octet-stream' })
      if (up.error) throw up.error
      const caption = text.trim()
      try {
        await post(kind, await lock.encrypt({ t: caption, n: file.name.slice(0, 120) }), caption, {
          path,
          size: locked.size,
          mime: mime.split(';')[0],
        })
      } catch (e) {
        await supabase.storage.from('tour-files').remove([path]) // not sent: don't keep the file
        throw e
      }
      setText('')
      setTicket(false)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy('')
    }
  }

  async function record() {
    if (recording) return recording.stop()
    if (!lock) return
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      const mime = pickMime((m) => MediaRecorder.isTypeSupported(m))
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      const chunks: Blob[] = []
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      const cap = window.setTimeout(() => rec.state === 'recording' && rec.stop(), 120_000) // 2 minutes at most
      rec.onstop = () => {
        window.clearTimeout(cap)
        stream.getTracks().forEach((t) => t.stop())
        setRecording(null)
        const type = (rec.mimeType || mime || 'audio/webm').split(';')[0]
        const blob = new Blob(chunks, { type })
        if (blob.size > 1500) void sendFile(new File([blob], `voice.${type.split('/')[1] ?? 'webm'}`, { type }), 'voice')
      }
      rec.start()
      setRecording({ stop: () => rec.state === 'recording' && rec.stop(), started: Date.now() })
      setNow(Date.now())
    } catch {
      setError('The microphone is blocked. Allow it for this site, then try again.')
    }
  }

  async function remove(m: TourMessage) {
    setError('')
    const { data, error } = await supabase.rpc('delete_tour_message', { p_id: m.id })
    if (error) return setError(errorText(error))
    if (data) await supabase.storage.from('tour-files').remove([data as string])
    setMessages((all) => all.filter((x) => x.id !== m.id))
  }

  async function openFile(m: TourMessage) {
    if (!lock) return
    setBusy(m.id)
    const url = await openChatFile(lock, m)
    setBusy('')
    if (!url) return setError('This file could not be opened on this device.')
    const a = document.createElement('a')
    a.href = url
    a.download = opened[m.id]?.n ?? 'file'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  const latestTicket = [...messages].reverse().find((m) => m.tag === 'ticket')
  const QUICK: { label: string; icon: typeof MapIcon; run: () => void }[] = [
    { label: 'Plan', icon: CalendarDays, run: () => onTab('plan') },
    { label: 'Checklist', icon: CheckSquare, run: () => onTab('check') },
    { label: 'Costs', icon: Wallet, run: () => onTab('costs') },
    { label: 'Map', icon: MapIcon, run: () => onTab('map') },
    { label: 'Files', icon: FolderOpen, run: () => onTab('files') },
    { label: 'People', icon: Users, run: () => onTab('people') },
    ...(latestTicket
      ? [{ label: 'Ticket', icon: Ticket, run: () => (latestTicket.kind === 'image' ? onTab('files') : void openFile(latestTicket)) }]
      : []),
  ]
  const canDelete = (m: TourMessage) => m.author_id === me || role === 'owner' || role === 'moderator'

  return (
    <div className="tour-chat">
      <p className="tour-chat-lock">
        <Lock size={13} strokeWidth={2} aria-hidden />
        End-to-end encrypted. Only people in this tour can read messages, photos, voice notes and files.
        Messages to @haatmilaoai are sent to the AI to answer.
      </p>

      <div className="no-scrollbar -mx-4 mb-2 flex gap-1.5 overflow-x-auto px-4" role="toolbar" aria-label="Open part of the tour">
        {QUICK.map(({ label, icon: Icon, run }) => (
          <button key={label} type="button" onClick={run} className="tour-quick">
            <Icon size={14} strokeWidth={1.9} aria-hidden /> {label}
          </button>
        ))}
      </div>

      <div className="tour-chat-thread" aria-live="polite">
        {more && (
          <button type="button" className="tour-quick mx-auto mb-2" onClick={() => void load(messages[0]?.created_at)}>
            Older messages
          </button>
        )}
        {messages.length === 0 && (
          <p className="py-8 text-center text-sm text-ink-500">
            No messages yet. Say hello, share the plan, or ask @haatmilaoai.
          </p>
        )}
        {messages.map((m, i) => {
          const mine = m.author_id === me
          const first = i === 0 || messages[i - 1].author_id !== m.author_id
          if (m.kind === 'ai') {
            const ai = readAiMessage(m.body)
            return (
              <div key={m.id} className="tour-msg tour-msg-ai">
                <p className="tour-msg-who">
                  <Bot size={13} strokeWidth={2} aria-hidden /> Haatmilao AI · not encrypted
                </p>
                <p className="whitespace-pre-line">{ai.text}</p>
                {ai.show && (
                  <button type="button" className="tour-quick mt-1.5" onClick={() => onTab(ai.show!)}>
                    Open {ai.show === 'check' ? 'checklist' : ai.show}
                  </button>
                )}
              </div>
            )
          }
          const o = opened[m.id]
          return (
            <div key={m.id} className={`tour-row ${mine ? 'is-mine' : ''}`}>
              {!mine && (first ? <Avatar name={nameOf(m.author_id)} size={28} /> : <span className="w-7 shrink-0" />)}
              <div className={`tour-msg ${mine ? 'tour-msg-mine' : ''}`}>
                {!mine && first && <p className="tour-msg-who">{nameOf(m.author_id)}</p>}
                {m.tag === 'ticket' && (
                  <p className="tour-msg-tag">
                    <Ticket size={12} strokeWidth={2} aria-hidden /> Ticket
                  </p>
                )}
                {m.kind === 'image' &&
                  (media[m.id] ? (
                    <img src={media[m.id]!} alt={o?.n ?? 'Photo'} className="tour-photo" loading="lazy" />
                  ) : (
                    <span className="tour-photo tour-photo-wait" aria-label="Opening photo" />
                  ))}
                {m.kind === 'voice' &&
                  (media[m.id] ? <audio controls preload="metadata" src={media[m.id]!} className="tour-voice" /> : <span className="text-sm">Voice note…</span>)}
                {m.kind === 'file' && (
                  <button type="button" className="tour-file" onClick={() => void openFile(m)} disabled={busy === m.id}>
                    <FileText size={18} strokeWidth={1.7} aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-left">{o?.n ?? 'File'}</span>
                    <span className="shrink-0 text-xs opacity-70">{Math.max(1, Math.round((m.file_size ?? 0) / 1024))} KB</span>
                  </button>
                )}
                {o === null ? (
                  <p className="text-sm italic opacity-70">Can't open this message on this device yet.</p>
                ) : o?.t ? (
                  <p className="whitespace-pre-line break-words">
                    {splitMentions(o.t, handles).map((p, j) =>
                      p.mention ? (
                        <span key={j} className="tour-mention">
                          {p.text}
                        </span>
                      ) : (
                        <span key={j}>{p.text}</span>
                      ),
                    )}
                  </p>
                ) : o === undefined && m.kind === 'text' ? (
                  <p className="text-sm opacity-60">Opening…</p>
                ) : null}
                <p className="tour-msg-time">
                  {timeAgo(m.created_at)}
                  {canDelete(m) && (
                    <button type="button" className="tour-msg-del" aria-label="Delete message" onClick={() => void remove(m)}>
                      <Trash2 size={13} strokeWidth={1.8} />
                    </button>
                  )}
                </p>
              </div>
            </div>
          )
        })}
        <div ref={endRef} className="tour-chat-end" />
      </div>

      {lockError && <Notice>{lockError}</Notice>}
      {!lock && !lockError && <p className="py-2 text-center text-sm text-ink-500">Unlocking the chat…</p>}
      {lock && lock.version === null && (
        <Notice tone="info">
          Waiting for the chat key. Another member's phone shares it the next time they open this tour.
        </Notice>
      )}
      {error && <Notice>{error}</Notice>}

      {cancelled ? (
        <p className="py-3 text-center text-sm text-ink-500">This tour was cancelled. The chat is read-only.</p>
      ) : (
        <div className="tour-compose">
          {options.length > 0 && (
            <ul className="tour-mentions" role="listbox" aria-label="Mention someone">
              {options.map((o, j) => (
                <li key={o.handle}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={j === pick}
                    className={j === pick ? 'is-on' : ''}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      choose(o.handle)
                    }}
                  >
                    {o.kind === 'ai' ? (
                      <span className="tour-mention-ico"><Bot size={15} strokeWidth={1.9} /></span>
                    ) : o.kind === 'everyone' ? (
                      <span className="tour-mention-ico"><Users size={15} strokeWidth={1.9} /></span>
                    ) : (
                      <Avatar name={o.label} size={26} />
                    )}
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                    <span className="text-xs text-ink-500">@{o.handle}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-end gap-1.5">
            <button type="button" className="tour-tool" aria-label="Send a photo" onClick={() => photoRef.current?.click()} disabled={!lock?.version || Boolean(busy)}>
              <ImagePlus size={19} strokeWidth={1.7} />
            </button>
            <button type="button" className="tour-tool" aria-label="Send a file" onClick={() => fileRef.current?.click()} disabled={!lock?.version || Boolean(busy)}>
              <Paperclip size={19} strokeWidth={1.7} />
            </button>
            <textarea
              ref={box}
              rows={1}
              value={recording ? `Recording… ${Math.round((now - recording.started) / 1000)} s` : text}
              readOnly={Boolean(recording)}
              onChange={(e) => {
                setText(e.target.value.slice(0, 1500))
                setCaret(e.target.selectionStart)
                setPick(0)
              }}
              onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
              onKeyDown={onKey}
              placeholder={lock?.version ? 'Message, @ to mention' : 'Waiting for the chat key…'}
              aria-label="Message"
              className="tour-input"
              disabled={!lock?.version}
            />
            {text.trim() && !recording ? (
              <button type="button" className="tour-send" aria-label="Send" onClick={() => void sendText()} disabled={Boolean(busy)}>
                <Send size={18} strokeWidth={1.9} />
              </button>
            ) : (
              <button
                type="button"
                className={`tour-send ${recording ? 'is-recording' : ''}`}
                aria-label={recording ? 'Stop and send the voice note' : 'Record a voice note'}
                onClick={() => void record()}
                disabled={!lock?.version || (Boolean(busy) && !recording)}
              >
                {recording ? <Square size={16} strokeWidth={2.4} /> : <Mic size={18} strokeWidth={1.9} />}
              </button>
            )}
          </div>
          <label className="mt-1.5 flex w-fit items-center gap-1.5 text-xs text-ink-500">
            <input type="checkbox" checked={ticket} onChange={(e) => setTicket(e.target.checked)} />
            <Receipt size={13} strokeWidth={1.8} aria-hidden /> The next photo or file is a ticket
          </label>
          {busy && busy !== 'text' && <p className="mt-1 text-xs text-ink-500">Locking and sending…</p>}
          <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void sendFile(f, 'image')
            e.target.value = ''
          }} />
          <input ref={fileRef} type="file" accept={FILE_TYPES} hidden onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void sendFile(f, f.type.startsWith('image/') ? 'image' : 'file')
            e.target.value = ''
          }} />
        </div>
      )}
    </div>
  )
}

/** Open the tour's lock (keys) once per tour screen; shares keys with new devices every 10 s while open. */
export function useTourLock(tourId: string, me: string, memberCount: number) {
  const [lock, setLock] = useState<TourLock | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!tourId || !me) return
    let live = true
    openTour(tourId, me)
      .then((l) => live && setLock(l))
      .catch(() => live && setError('This browser cannot lock messages (private mode?). Try another browser.'))
    return () => {
      live = false
    }
  }, [tourId, me])
  // someone joined or left, or the key is still missing: sync again
  useEffect(() => {
    if (!lock) return
    void lock.sync().then(() => setTick((t) => t + 1))
    const t = window.setInterval(() => void lock.sync().then(() => setTick((x) => x + 1)), lock.version ? 10_000 : 5_000)
    return () => window.clearInterval(t)
  }, [lock, memberCount, lock?.version])
  return { lock, error, tick }
}
