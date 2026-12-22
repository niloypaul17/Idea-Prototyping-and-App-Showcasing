// The tour's group chat, laid out like Messenger and end-to-end encrypted (src/lib/e2ee.ts): messages,
// photos, voice notes, files and reply quotes are locked on this phone before they leave it; only
// members' devices can open them.
//   Thread   bubbles grouped by person, newest at the bottom; older messages load when you scroll up.
//            Hold a message (right-click on a computer) to Reply, Copy, Pin or Delete it.
//   Pinned   a bar under the header with the latest pin; tap it for the list.
//   Composer at the bottom: "+" (the tray: invite code, share, costs, map, plan, games, files...),
//            camera, photo, voice note, the message box with emoji, and the tour's one-tap emoji.
//   @name mentions a member, @everyone tells all, @haatmilaoai asks Haatmilao AI (that one message is
//   sent to the AI; its answers are marked "not encrypted"). Mentions send a notification without text.
// Live through Supabase Realtime.
import { FileViewer, type OpenedFile } from './FileViewer'
import { PollCard, PollMaker, type Tally } from './Poll'
import { useWallpaper } from '../../lib/chatWallpaper'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import imageCompression from 'browser-image-compression'
import {
  ArrowDown,
  Bot,
  Camera,
  ChevronRight,
  FileText,
  Mic,
  Phone,
  Pin,
  Plus,
  Reply,
  SendHorizontal,
  Smile,
  Ticket,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react'
import { supabase, errorText } from '../../lib/supabase'
import { openTour, type ChatPayload, type TourLock } from '../../lib/e2ee'
import type { CallKind } from '../../lib/call'
import { sendPendingPushes } from '../../lib/push'
import { pickMime } from '../../lib/voice'
import {
  CHAT_BACKGROUNDS,
  applyMention,
  bubbleGroup,
  findMentions,
  handlesFor,
  mentionQuery,
  quoteOf,
  readAiMessage,
  splitMentions,
  suggestMentions,
  type TourTabId,
} from '../../lib/tourChat'
import { Avatar } from '../ui'
import { Sheet } from '../Sheet'
import { ChatTray, type TrayAction } from './ChatTray'
import { EmojiPicker } from './EmojiPicker'
import { MessageMenu, type MenuAction } from './MessageMenu'
import type { Tour, TourMember } from '../../types'
import './chat.css'
import { getLang, locale, t as tr } from '../../lib/i18n'

export interface TourMessage {
  id: string
  tour_id: string
  author_id: string | null
  kind: 'text' | 'image' | 'voice' | 'file' | 'ai' | 'system'
  body: string
  file_path: string | null
  file_size: number | null
  mime: string | null
  tag: 'ticket' | 'call' | null
  created_at: string
  pinned_at?: string | null
  /** a call message: when the call ended (nobody left in it) and how long it was */
  call_ended_at?: string | null
  call_seconds?: number | null
}

type Opened = ChatPayload | null | undefined // undefined = not opened yet, null = can't

const COLS = 'id, tour_id, author_id, kind, body, file_path, file_size, mime, tag, created_at, pinned_at, call_ended_at, call_seconds'
const PAGE = 60
const MAX_FILE = 9.5 * 1024 * 1024
const FILE_TYPES =
  'image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain,.docx,.xlsx,.pptx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation'
const CALL_FRESH_MS = 2 * 60 * 60_000 // a call message offers "Join" for two hours

/** Open a locked chat file (photo, voice note, document) and give a link this page can show. */
export async function openChatFile(lock: TourLock, m: TourMessage): Promise<string | null> {
  if (!m.file_path) return null
  const { data } = await supabase.storage.from('tour-files').download(m.file_path)
  if (!data) return null
  const plain = await lock.decryptFile(data, m.body)
  if (!plain) return null
  return URL.createObjectURL(new Blob([plain], { type: m.mime ?? 'application/octet-stream' }))
}

// how long a call was: "45 s", "2 min 14 s", "1 h 5 min"
export function callLength(s: number) {
  if (s < 60) return tr('{n} s', { n: s })
  const min = Math.floor((s % 3600) / 60)
  const short = (key: string, n: number) => (n ? ` ${tr(key, { n })}` : '')
  if (s < 3600) return tr('{n} min', { n: min }) + short('{n} s', s % 60)
  return tr('{n} h', { n: Math.floor(s / 3600) }) + short('{n} min', min)
}

// "Today 3:42 PM", "Yesterday 9:10 AM", "Sat 5 Dec, 8:00 PM" (Dhaka time)
function stamp(iso: string) {
  const d = new Date(iso)
  const day = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })
  const time = d.toLocaleTimeString(getLang() === 'bn' ? 'bn-BD' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka' })
  const today = new Date()
  const yesterday = new Date(Date.now() - 86_400_000)
  if (day(d) === day(today)) return tr('Today {time}', { time })
  if (day(d) === day(yesterday)) return tr('Yesterday {time}', { time })
  return `${d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Dhaka' })}, ${time}`
}

/** Hold for 450 ms (finger) or right-click (mouse) to open the message menu. */
function useHold(open: (id: string) => void) {
  const t = useRef<{ timer: number; x: number; y: number } | null>(null)
  const fired = useRef(0) // when the menu last opened, so the tap that ends the hold does not also open the photo or file
  const cancel = () => {
    if (t.current) window.clearTimeout(t.current.timer)
    t.current = null
  }
  return (id: string) => ({
    // photos, files and links are buttons too: holding them must open the menu (only the audio player keeps its own touch)
    onClickCapture: (e: React.MouseEvent) => {
      if (Date.now() - fired.current < 700) (e.preventDefault(), e.stopPropagation())
    },
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.pointerType === 'mouse' || (e.target as Element).closest('audio')) return
      cancel()
      t.current = {
        x: e.clientX,
        y: e.clientY,
        timer: window.setTimeout(() => {
          navigator.vibrate?.(12)
          fired.current = Date.now()
          open(id)
          t.current = null
        }, 450),
      }
    },
    onPointerMove: (e: ReactPointerEvent) => {
      if (t.current && Math.hypot(e.clientX - t.current.x, e.clientY - t.current.y) > 10) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault()
      cancel()
      fired.current = Date.now()
      open(id)
    },
  })
}

export function TourChat({
  tour,
  members,
  me,
  role,
  lock,
  lockError,
  keysTick,
  pinnedOpen,
  onOpen,
  onTray,
  onCall,
  callRef,
  draft,
}: {
  tour: Tour
  members: TourMember[]
  me: string
  role: 'owner' | 'moderator' | 'member' | undefined
  lock: TourLock | null
  lockError: string
  /** goes up after every key sync: retry what could not be opened yet */
  keysTick: number
  /** the pinned list is open (Tour.tsx keeps it in the address, ?tab=pinned) */
  pinnedOpen: boolean
  onOpen: (t: TourTabId | 'pinned' | null) => void
  /** tray tiles that are not about sending: invite code, share, games */
  onTray: (a: 'code' | 'share' | 'games' | 'tickets' | 'stay' | 'travel') => void
  /** open the call screen; `joining` = joining a call that someone else started */
  onCall: (kind: CallKind, joining: boolean) => void
  /** the header's call buttons start a call through this (the locked call message goes first) */
  callRef: { current: ((kind: CallKind) => void) | null }
  /** text to put in the message box, not sent (a place shared from the hotel map) */
  draft?: string
}) {
  const [messages, setMessages] = useState<TourMessage[]>([])
  const [more, setMore] = useState(false)
  const [opened, setOpened] = useState<Record<string, Opened>>({})
  // photo/voice links: null = opening, '' = not openable yet (no key on this device)
  const [media, setMedia] = useState<Record<string, string | null>>({})
  const [pins, setPins] = useState<TourMessage[]>([])
  const [text, setText] = useState('')
  const [caret, setCaret] = useState(0)
  const [pick, setPick] = useState(0)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [dropping, setDropping] = useState(false) // files are being dragged over the chat (computers)
  const [ticket, setTicket] = useState(false)
  const [viewing, setViewing] = useState<OpenedFile | null>(null)
  const [panel, setPanel] = useState<'' | 'tray' | 'emoji'>('')
  const [replyTo, setReplyTo] = useState<TourMessage | null>(null)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [flash, setFlash] = useState('')
  const [atEnd, setAtEnd] = useState(true)
  const [recording, setRecording] = useState<{ stop: (send: boolean) => void; started: number } | null>(null)
  const [now, setNow] = useState(Date.now())
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (draft) setText((t) => t || draft)
  }, [draft])
  const photoRef = useRef<HTMLInputElement>(null)
  const [makingPoll, setMakingPoll] = useState(false)
  // HD: send photos at full size (default). Off = smaller photos to save mobile data. Kept on this phone.
  const [hd, setHd] = useState(() => localStorage.getItem('tourPhotoHd') !== '0')
  const cameraRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const stick = useRef(true) // reading the newest messages: keep following them
  const keepFrom = useRef<number | null>(null) // scrollHeight before older messages were added
  const cancelled = tour.status === 'cancelled'
  const canSend = Boolean(lock?.version) && !cancelled
  const bg = CHAT_BACKGROUNDS.find((b) => b.id === tour.chat_bg) ?? CHAT_BACKGROUNDS[0]
  // the tour's shared photo background (same on every device) wins over the shared theme; a soft shade keeps text readable
  const wall = useWallpaper(tour.id, lock, keysTick)
  const threadBg = wall
    ? `linear-gradient(rgb(0 0 0 / 0.3), rgb(0 0 0 / 0.3)), url("${wall}") center / cover no-repeat`
    : bg.css === 'transparent'
      ? undefined
      : bg.css
  const quickEmoji = tour.chat_emoji || '👍'

  const people = useMemo(
    () => members.map((m) => ({ id: m.user_id, name: m.profiles?.full_name ?? 'Member', photo: m.profiles?.avatar ?? null })),
    [members],
  )
  const handles = useMemo(() => handlesFor(people), [people])
  const nameOf = (id: string | null) =>
    id === null ? tr('Haatmilao AI') : id === me ? tr('You') : (people.find((p) => p.id === id)?.name ?? tr('Someone who left'))

  // ---------- load, then live ----------
  const load = useCallback(
    async (before?: string) => {
      let q = supabase.from('tour_messages').select(COLS).eq('tour_id', tour.id).order('created_at', { ascending: false }).limit(PAGE)
      if (before) q = q.lt('created_at', before)
      const { data } = await q
      const rows = ((data ?? []) as TourMessage[]).reverse()
      setMore(rows.length === PAGE)
      if (before) keepFrom.current = scroller.current?.scrollHeight ?? null
      setMessages((m) => (before ? [...rows, ...m] : rows))
      return rows.length
    },
    [tour.id],
  )
  const loadPins = useCallback(async () => {
    const { data } = await supabase
      .from('tour_messages')
      .select(COLS)
      .eq('tour_id', tour.id)
      .not('pinned_at', 'is', null)
      .order('pinned_at', { ascending: false })
      .limit(20)
    setPins((data ?? []) as TourMessage[])
  }, [tour.id])

  useEffect(() => {
    void load()
    void loadPins()
    const ch = supabase
      .channel(`tour-chat:${tour.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'tour_messages', filter: `tour_id=eq.${tour.id}` },
        (p) => setMessages((m) => (m.some((x) => x.id === p.new.id) ? m : [...m, p.new as TourMessage])),
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'tour_messages', filter: `tour_id=eq.${tour.id}` },
        (p) => {
          const row = p.new as TourMessage
          setMessages((m) =>
            m.map((x) => (x.id === row.id ? { ...x, pinned_at: row.pinned_at, call_ended_at: row.call_ended_at, call_seconds: row.call_seconds } : x)),
          )
          void loadPins()
        },
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'tour_messages' }, (p) => {
        const gone = (p.old as { id: string }).id
        setMessages((m) => m.filter((x) => x.id !== gone))
        setPins((m) => m.filter((x) => x.id !== gone))
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [tour.id, load, loadPins])

  // open (decrypt) new messages and pins
  useEffect(() => {
    if (!lock) return
    const todo = [...messages, ...pins].filter(
      (m, i, all) => m.kind !== 'ai' && m.kind !== 'system' && opened[m.id] === undefined && all.findIndex((x) => x.id === m.id) === i,
    )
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
  }, [messages, pins, lock, opened])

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
    for (const m of todo) void openChatFile(lock, m).then((url) => setMedia((x) => ({ ...x, [m.id]: url ?? '' })))
  }, [messages, lock, media])

  // ---------- scrolling: start at the newest, follow new ones while reading the end ----------
  const toEnd = useCallback((smooth = false) => {
    const el = scroller.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  }, [])
  const lastId = messages[messages.length - 1]?.id
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    if (keepFrom.current !== null) {
      // older messages went in on top: stay on the same message
      el.scrollTop += el.scrollHeight - keepFrom.current
      keepFrom.current = null
      return
    }
    const mine = messages[messages.length - 1]?.author_id === me
    if (stick.current || mine) toEnd(messages.length > PAGE / 2 && !mine ? false : true)
    // (a block body: effects must not return a value)
  }, [lastId, messages, me, toEnd])
  // the keyboard opening makes the thread shorter: keep the newest message in view
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const keep = () => stick.current && toEnd()
    vv.addEventListener('resize', keep)
    return () => vv.removeEventListener('resize', keep)
  }, [toEnd])

  function onScroll() {
    const el = scroller.current
    if (!el) return
    const end = el.scrollHeight - el.scrollTop - el.clientHeight < 140
    stick.current = end
    if (end !== atEnd) setAtEnd(end)
    if (el.scrollTop < 80 && more && keepFrom.current === null) void load(messages[0]?.created_at)
  }

  async function jumpTo(id: string) {
    onOpen(null)
    setPanel('')
    // load older pages until the message is there (at most 5 pages)
    let tries = 0
    let oldest = messages[0]?.created_at
    while (!document.getElementById(`m-${id}`) && tries < 5 && oldest) {
      const { data } = await supabase
        .from('tour_messages')
        .select(COLS)
        .eq('tour_id', tour.id)
        .lt('created_at', oldest)
        .order('created_at', { ascending: false })
        .limit(PAGE)
      const rows = ((data ?? []) as TourMessage[]).reverse()
      if (!rows.length) break
      oldest = rows[0].created_at
      setMessages((m) => [...rows, ...m.filter((x) => !rows.some((r) => r.id === x.id))])
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      tries++
    }
    const el = document.getElementById(`m-${id}`)
    if (!el) return setError(tr('That message is too old to show here.'))
    stick.current = false
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    setFlash(id)
    window.setTimeout(() => setFlash(''), 1600)
  }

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
    // Enter sends on a computer; on a phone Enter is a new line (the send button sends)
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) {
      e.preventDefault()
      void sendText()
    }
  }
  function typeIn(s: string) {
    const at = caret >= 0 ? caret : text.length
    const next = (text.slice(0, at) + s + text.slice(at)).slice(0, 1500)
    setText(next)
    setCaret(at + s.length)
  }
  // the message box grows up to about five lines
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 124)}px`
  }, [text])

  // ---------- sending ----------
  function replyFields(): Partial<ChatPayload> {
    if (!replyTo) return {}
    const o = opened[replyTo.id]
    const what =
      replyTo.kind === 'image' ? 'Photo' : replyTo.kind === 'voice' ? 'Voice note' : replyTo.kind === 'file' ? (o?.n ?? 'File') : ''
    const words = replyTo.kind === 'ai' ? readAiMessage(replyTo.body).text : (o?.t ?? '')
    return { r: replyTo.id, rq: quoteOf(words || what, 110), rw: replyTo.author_id === null ? 'Haatmilao AI' : nameOf(replyTo.author_id) }
  }

  async function post(
    kind: TourMessage['kind'],
    payload: ChatPayload,
    words: string,
    opts: { file?: { path: string; size: number; mime: string }; all?: boolean; tag?: 'call' } = {},
  ) {
    if (!lock) throw new Error('The chat is still locked on this device.')
    const found = findMentions(words, handles)
    const { error } = await supabase.rpc('send_tour_message', {
      p_tour: tour.id,
      p_kind: kind,
      p_body: await lock.encrypt(payload),
      p_file_path: opts.file?.path ?? null,
      p_file_size: opts.file?.size ?? null,
      p_mime: opts.file?.mime ?? null,
      p_tag: opts.tag ?? (ticket && kind !== 'text' ? 'ticket' : null),
      p_mentions: found.ids,
      p_all: found.all || Boolean(opts.all),
    })
    if (error) throw error
    if (found.ids.length || found.all || opts.all) sendPendingPushes()
    if (found.ai) {
      // only this message goes to the AI, sent by me, to be answered in the group
      void supabase.functions
        .invoke('ai-assistant', { body: { mode: 'tour', tour_id: tour.id, text: words } })
        .then(async ({ error: e }) => {
          if (!e) return
          const b = await (e as { context?: Response }).context?.json().catch(() => null)
          setError(b?.error ?? tr('Haatmilao AI could not answer. Try again.'))
        })
    }
  }

  async function sendText(words = text.trim()) {
    if (!words || !canSend || busy) return
    setBusy('text')
    setError('')
    try {
      await post('text', { t: words, ...replyFields() }, words)
      if (words === text.trim()) {
        setText('')
        setCaret(0)
      }
      setReplyTo(null)
      stick.current = true
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy('')
    }
  }

  async function sendFile(file: File, kind: 'image' | 'voice' | 'file', plain = false) {
    if (!lock || !canSend) return
    setError('')
    setBusy(kind)
    try {
      let blob: Blob = file
      let mime = file.type || 'application/octet-stream'
      if (kind === 'image' && mime !== 'image/gif') {
        // HD: full resolution, high quality, up to the 9.5 MB limit. Standard: smaller, less data, less storage.
        // Either way the photo is re-saved, which removes hidden data such as the GPS place it was taken at.
        blob = await imageCompression(
          file,
          hd
            ? { maxSizeMB: 9, maxWidthOrHeight: 8000, initialQuality: 0.95, useWebWorker: false }
            : { maxSizeMB: 0.6, maxWidthOrHeight: 1600, useWebWorker: false },
        )
        mime = 'image/jpeg'
      }
      if (blob.size > MAX_FILE) throw new Error('Files can be up to 9.5 MB.')
      const locked = await lock.encryptFile(blob)
      const path = `${tour.id}/${crypto.randomUUID()}.bin`
      const up = await supabase.storage.from('tour-files').upload(path, locked, { contentType: 'application/octet-stream' })
      if (up.error) throw up.error
      const caption = plain ? '' : text.trim() // several files: the words and the reply go with the first one only
      try {
        await post(kind, { t: caption, n: file.name.slice(0, 120), ...(plain ? {} : replyFields()) }, caption, {
          file: { path, size: locked.size, mime: mime.split(';')[0] },
        })
      } catch (e) {
        await supabase.storage.from('tour-files').remove([path]) // not sent: don't keep the file
        throw e
      }
      setText('')
      setTicket(false)
      setReplyTo(null)
      stick.current = true
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy('')
    }
  }

  /** Several at once: one after another, so they arrive in order (10 at most, to stay inside the send limit). */
  async function sendFiles(list: FileList | null) {
    const files = [...(list ?? [])] // copied first: clearing the input empties the list
    for (const [i, f] of files.slice(0, 10).entries()) await sendFile(f, f.type.startsWith('image/') ? 'image' : 'file', i > 0)
    if (files.length > 10) setError(tr('Send up to 10 files at a time.'))
  }

  // Hold the mic to record, let go to send, slide left to cancel (like WhatsApp). Keyboard users press Enter or
  // Space instead: that starts a recording they send or cancel with the buttons.
  const held = useRef({ mode: 'tap' as 'tap' | 'hold', down: false })
  const recRef = useRef<{ stop: (send: boolean) => void; started: number } | null>(null)
  const [slide, setSlide] = useState(false)
  function micDown(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.button !== 0 || !canSend || busy) return
    e.preventDefault()
    const x0 = e.clientX
    held.current = { mode: 'hold', down: true }
    const move = (ev: PointerEvent) => setSlide(ev.clientX - x0 < -70)
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      held.current.down = false
      const cancel = ev.type === 'pointercancel' || ev.clientX - x0 < -70
      setSlide(false)
      const r = recRef.current
      if (r) r.stop(!cancel && Date.now() - r.started > 600) // under 0.6 s is a tap, not a note
      else if (!cancel) setError(tr('Hold the mic button while you speak, let go to send.'))
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    void record()
  }

  async function record() {
    if (!canSend || recording) return
    setError('')
    setPanel('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      if (held.current.mode === 'hold' && !held.current.down) {
        // let go before the microphone was ready (first time: the permission question): nothing to send
        stream.getTracks().forEach((t) => t.stop())
        setError(tr('Hold the mic button while you speak, let go to send.'))
        return
      }
      const mime = pickMime((m) => MediaRecorder.isTypeSupported(m))
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      const chunks: Blob[] = []
      let send = true
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      const cap = window.setTimeout(() => rec.state === 'recording' && rec.stop(), 120_000) // 2 minutes at most
      rec.onstop = () => {
        window.clearTimeout(cap)
        stream.getTracks().forEach((t) => t.stop())
        setRecording(null)
        const type = (rec.mimeType || mime || 'audio/webm').split(';')[0]
        const blob = new Blob(chunks, { type })
        if (send && blob.size > 1500) void sendFile(new File([blob], `voice.${type.split('/')[1] ?? 'webm'}`, { type }), 'voice')
      }
      rec.start()
      const started = Date.now()
      const handle = {
        stop: (s: boolean) => {
          send = s
          if (rec.state === 'recording') rec.stop()
          recRef.current = null
        },
        started,
      }
      recRef.current = handle
      setRecording(handle)
      setNow(started)
    } catch {
      setError(tr('The microphone is blocked. Allow it in Settings > Permissions, then try again.'))
    }
  }

  /** Start a call: a locked message tells everyone (with a notification) and offers Join. */
  async function startCall(kind: CallKind) {
    if (!canSend) return
    // a call is already going on in this tour: join it instead of starting a second one
    const open = [...messages].reverse().find((m) => callOpen(m))
    if (open) return onCall(kind, true)
    try {
      await post('text', { t: kind === 'video' ? 'Started a video call' : 'Started a voice call', call: kind }, '', { all: true, tag: 'call' })
    } catch (e) {
      setError(errorText(e))
    }
    onCall(kind, false)
  }

  useEffect(() => {
    callRef.current = (k) => void startCall(k)
    return () => {
      callRef.current = null
    }
  })

  // ---------- the hold menu ----------
  const hold = useHold(setMenuFor)
  const menuMsg = messages.find((m) => m.id === menuFor) ?? pins.find((m) => m.id === menuFor) ?? null
  const canDelete = (m: TourMessage) => m.author_id === me || role === 'owner' || role === 'moderator'
  async function menuAction(a: MenuAction) {
    const m = menuMsg
    setMenuFor(null)
    if (!m) return
    setError('')
    const o = opened[m.id]
    if (a === 'reply') {
      setReplyTo(m)
      requestAnimationFrame(() => box.current?.focus())
    } else if (a === 'copy') {
      await navigator.clipboard.writeText(m.kind === 'ai' ? readAiMessage(m.body).text : (o?.t ?? '')).catch(() => {})
    } else if (a === 'pin' || a === 'unpin') {
      const { error } = await supabase.rpc('pin_tour_message', { p_id: m.id, p_pin: a === 'pin' })
      if (error) setError(errorText(error))
      else {
        const at = a === 'pin' ? new Date().toISOString() : null
        setMessages((all) => all.map((x) => (x.id === m.id ? { ...x, pinned_at: at } : x)))
        void loadPins()
      }
    } else if (a === 'save') {
      void saveFile(m)
    } else if (a === 'delete') {
      const { data, error } = await supabase.rpc('delete_tour_message', { p_id: m.id })
      if (error) return setError(errorText(error))
      if (data) await supabase.storage.from('tour-files').remove([data as string])
      setMessages((all) => all.filter((x) => x.id !== m.id))
      setPins((all) => all.filter((x) => x.id !== m.id))
    }
  }

  async function saveFile(m: TourMessage) {
    if (!lock) return
    setBusy(m.id)
    const url = await openChatFile(lock, m)
    setBusy('')
    if (!url) return setError(tr('This file could not be opened on this device.'))
    setViewing({ url, name: opened[m.id]?.n ?? 'file', mime: m.mime ?? 'application/octet-stream', ticket: m.tag === 'ticket', fresh: true })
  }

  // ---------- polls: votes are hidden messages; each phone counts the latest vote of each person ----------
  const tally = useMemo<Tally>(() => {
    const t: Tally = {}
    for (const m of messages) {
      const v = opened[m.id]?.vote
      if (v && m.author_id) (t[v.p] ??= {})[m.author_id] = v.i
    }
    return t
  }, [messages, opened])
  const shown = useMemo(() => messages.filter((m) => !opened[m.id]?.vote), [messages, opened])

  async function sendPoll(q: string, options: string[]) {
    try {
      await post('text', { t: q, poll: { o: options } }, '')
      setMakingPoll(false)
      stick.current = true
    } catch (e) {
      setError(errorText(e))
    }
  }
  async function vote(pollId: string, i: number) {
    try {
      await post('text', { t: '', vote: { p: pollId, i } }, '')
    } catch (e) {
      setError(errorText(e))
    }
  }

  function tray(a: TrayAction) {
    setPanel('')
    if (a === 'poll') return setMakingPoll(true)
    if (a === 'photo') return photoRef.current?.click()
    if (a === 'hd') {
      localStorage.setItem('tourPhotoHd', hd ? '0' : '1')
      return setHd(!hd)
    }
    if (a === 'code' || a === 'share' || a === 'games' || a === 'tickets' || a === 'stay' || a === 'travel') return onTray(a)
    if (a === 'pinned') return onOpen('pinned')
    if (a === 'ticket') {
      setTicket(true)
      return fileRef.current?.click()
    }
    if (a === 'document') return fileRef.current?.click()
    onOpen(a)
  }

  // ---------- what one message looks like ----------
  function preview(m: TourMessage) {
    if (m.kind === 'ai') return quoteOf(readAiMessage(m.body).text)
    const o = opened[m.id]
    if (o?.t) return quoteOf(o.t)
    return m.kind === 'image' ? tr('Photo') : m.kind === 'voice' ? tr('Voice note') : m.kind === 'file' ? (o?.n ?? tr('File')) : tr('Message')
  }

  const typing = text.trim().length > 0
  const latestPin = pins[0]
  const freshCall = (m: TourMessage) => Date.now() - Date.parse(m.created_at) < CALL_FRESH_MS
  // a call can be joined while it has not ended (calls from before 14 Dec have no end, so the 2-hour rule)
  const callOpen = (m: TourMessage) => m.tag === 'call' && !m.call_ended_at && freshCall(m)

  return (
    <div
      className="chat-body"
      onDragOver={(e) => {
        if (!canSend || !e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDropping(true)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDropping(false)}
      onDrop={(e) => {
        if (!canSend || !e.dataTransfer.files.length) return
        e.preventDefault()
        setDropping(false)
        void sendFiles(e.dataTransfer.files)
      }}
    >
      {dropping && <p className="chat-drop">{tr('Drop the files to send them')}</p>}
      {viewing && <FileViewer file={viewing} onClose={() => setViewing(null)} />}
      {latestPin && (
        <button type="button" className="chat-pinbar" onClick={() => onOpen('pinned')}>
          <Pin size={15} strokeWidth={2} aria-hidden className="shrink-0 text-accent-strong" />
          <span className="min-w-0 flex-1 truncate text-left">
            <span className="font-medium text-ink-950">{nameOf(latestPin.author_id)}: </span>
            {preview(latestPin)}
          </span>
          {pins.length > 1 && <span className="shrink-0 text-xs text-ink-500">{tr('{n} pinned', { n: pins.length })}</span>}
          <ChevronRight size={16} className="shrink-0 text-ink-500" aria-hidden />
        </button>
      )}

      <div
        ref={scroller}
        onScroll={onScroll}
        className={`chat-thread ${bg.dark || wall ? 'is-dark-bg' : ''}`}
        style={{ background: threadBg }}
        aria-live="polite"
      >
        <div className="chat-thread-inner">
          <div className="chat-intro">
            <p className="text-[15px] font-semibold">{tour.title}</p>
            <p className="mt-1 text-xs leading-5 opacity-85">
              {tr('Messages, photos, voice notes, files and calls here are end-to-end encrypted. Only people here can open them. Messages to @haatmilaoai go to the AI to answer.')}
            </p>
          </div>
          {more && <p className="py-2 text-center text-xs opacity-85">{tr('Scroll up for older messages')}</p>}
          {messages.length === 0 && (
            <p className="py-6 text-center text-sm opacity-85">{tr('No messages yet. Say hello, or ask @haatmilaoai.')}</p>
          )}
          {shown.map((m, i) => {
            const prev = shown[i - 1]
            const next = shown[i + 1]
            const gap = !prev || Date.parse(m.created_at) - Date.parse(prev.created_at) > 60 * 60_000
            const sep = gap && <p className="chat-time-sep">{stamp(m.created_at)}</p>
            const pinned = Boolean(m.pinned_at)

            if (m.kind === 'ai' || m.kind === 'system') {
              const ai = readAiMessage(m.body)
              return (
                <div key={m.id} id={`m-${m.id}`}>
                  {sep}
                  <div className={`chat-ai ${flash === m.id ? 'is-flash' : ''}`} {...hold(m.id)}>
                    <p className="chat-ai-who">
                      <Bot size={13} strokeWidth={2} aria-hidden /> {tr('Haatmilao AI · not encrypted')}
                      {pinned && <Pin size={12} className="ml-auto" aria-label={tr('Pinned')} />}
                    </p>
                    <p className="whitespace-pre-line">{ai.text}</p>
                    {ai.show && (
                      <button type="button" className="chat-chip mt-2" onClick={() => onOpen(ai.show!)}>
                        {tr('Open: {what}', { what: tr({ chat: 'Chat', plan: 'Plan', check: 'Checklist', costs: 'Costs', map: 'Map', files: 'Files', people: 'Members', guests: 'Who is coming', food: 'Food list', tasks: 'Tasks', links: 'Links' }[ai.show]) })}
                      </button>
                    )}
                  </div>
                </div>
              )
            }

            const mine = m.author_id === me
            const group = bubbleGroup(gap ? undefined : prev, m, next && !(Date.parse(next.created_at) - Date.parse(m.created_at) > 60 * 60_000) ? next : undefined)
            const firstOf = group === 'single' || group === 'first'
            const lastOf = group === 'single' || group === 'last'
            const o = opened[m.id]
            const isMedia = m.kind === 'image'
            const onlyEmoji = m.kind === 'text' && o?.t && !o.r && /^\p{Extended_Pictographic}(?:\p{Extended_Pictographic}|\u200d|\ufe0f|\s){0,7}$/u.test(o.t)

            // a call message
            if (o?.call) {
              return (
                <div key={m.id} id={`m-${m.id}`}>
                  {sep}
                  <div className="chat-call-note">
                    {o.call === 'video' ? <Video size={16} aria-hidden /> : <Phone size={16} aria-hidden />}
                    {m.call_ended_at ? (
                      <span>
                        {o.call === 'video' ? tr('Video call') : tr('Voice call')}
                        {m.call_seconds != null ? ` · ${callLength(m.call_seconds)}` : ` · ${tr('Ended')}`}
                      </span>
                    ) : (
                      <span>
                        {mine ? (o.call === 'video' ? tr('You started a video call') : tr('You started a voice call')) : tr(o.call === 'video' ? '{name} started a video call' : '{name} started a voice call', { name: nameOf(m.author_id).split(' ')[0] })}
                      </span>
                    )}
                    {(m.tag === 'call' ? callOpen(m) : freshCall(m)) && !cancelled && (
                      <button type="button" className="chat-chip" onClick={() => onCall(o.call!, true)}>
                        {tr('Join')}
                      </button>
                    )}
                  </div>
                </div>
              )
            }

            return (
              <div key={m.id} id={`m-${m.id}`}>
                {sep}
                <div className={`chat-row ${mine ? 'is-mine' : ''} ${lastOf ? 'is-last' : ''}`}>
                  {!mine && (lastOf ? <Avatar name={nameOf(m.author_id)} photo={people.find((p) => p.id === m.author_id)?.photo} size={28} /> : <span className="w-7 shrink-0" />)}
                  <div className="chat-col">
                    {!mine && firstOf && <p className="chat-who">{nameOf(m.author_id).split(' ')[0]}</p>}
                    {o?.r && (
                      <button type="button" className="chat-quote" onClick={() => void jumpTo(o.r!)}>
                        <span className="chat-quote-who">
                          <Reply size={12} aria-hidden /> {o.rw === nameOf(me) ? tr('You') : o.rw}
                        </span>
                        <span className="line-clamp-2">{o.rq}</span>
                      </button>
                    )}
                    <div
                      className={`chat-bubble is-${group} ${mine ? 'is-mine' : ''} ${isMedia ? 'is-media' : ''} ${
                        onlyEmoji ? 'is-emoji' : ''
                      } ${flash === m.id ? 'is-flash' : ''}`}
                      {...hold(m.id)}
                    >
                      {m.tag === 'ticket' && (
                        <p className="chat-tag">
                          <Ticket size={12} strokeWidth={2} aria-hidden /> {tr('Ticket')}
                        </p>
                      )}
                      {m.kind === 'image' &&
                        (media[m.id] ? (
                          <img
                            src={media[m.id]!}
                            alt={o?.n ?? tr('Photo')}
                            className="chat-photo"
                            loading="lazy"
                            onLoad={() => stick.current && toEnd()}
                            onClick={() => setViewing({ url: media[m.id]!, name: o?.n ?? 'photo.jpg', mime: m.mime ?? 'image/jpeg', ticket: m.tag === 'ticket' })}
                          />
                        ) : (
                          <span className="chat-photo chat-photo-wait" aria-label={tr('Opening photo')} />
                        ))}
                      {m.kind === 'voice' &&
                        (media[m.id] ? (
                          <audio controls preload="metadata" src={media[m.id]!} className="chat-voice" />
                        ) : (
                          <span className="text-sm">{tr('Voice note…')}</span>
                        ))}
                      {m.kind === 'file' && (
                        <button type="button" className="chat-file" onClick={() => void saveFile(m)} disabled={busy === m.id}>
                          <FileText size={20} strokeWidth={1.7} aria-hidden />
                          <span className="min-w-0 flex-1 truncate text-left">{o?.n ?? tr('File')}</span>
                          <span className="shrink-0 text-xs opacity-85">{Math.max(1, Math.round((m.file_size ?? 0) / 1024))} {tr('KB')}</span>
                        </button>
                      )}
                      {o === null ? (
                        <p className="text-sm italic opacity-85">{tr('Waiting for a member\'s phone to unlock this older message. It opens by itself.')}</p>
                      ) : o?.poll ? (
                        <PollCard id={m.id} question={o.t} options={o.poll.o} tally={tally} me={me} canVote={canSend} onVote={(p, i) => void vote(p, i)} />
                      ) : o?.t ? (
                        <p className={`whitespace-pre-line break-words ${isMedia ? 'px-3 pb-2 pt-1.5' : ''}`}>
                          {splitMentions(o.t, handles).map((p, j) =>
                            p.mention ? (
                              <span key={j} className="chat-mention">
                                {p.text}
                              </span>
                            ) : (
                              <span key={j}>{p.text}</span>
                            ),
                          )}
                        </p>
                      ) : o === undefined && m.kind === 'text' ? (
                        <p className="text-sm opacity-85">{tr('Opening…')}</p>
                      ) : null}
                    </div>
                    {(lastOf || pinned) && (
                      <p className="chat-meta">
                        {pinned && <Pin size={11} aria-label={tr('Pinned')} />}
                        {lastOf && new Date(m.created_at).toLocaleTimeString(getLang() === 'bn' ? 'bn-BD' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka' })}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>


      {/* ---------- bottom: notes, reply, tray, composer ---------- */}
      <div className="chat-bottom">
        {!atEnd && (
          <button type="button" className="chat-to-end" aria-label={tr('Go to the newest message')} onClick={() => toEnd(true)}>
            <ArrowDown size={18} strokeWidth={2} />
          </button>
        )}
        {(lockError || error || (!lock && !lockError) || (lock && lock.version === null)) && (
          <p className={`chat-note ${error || lockError ? 'is-error' : ''}`} role={error || lockError ? 'alert' : undefined}>
            {lockError ||
              error ||
              (!lock ? tr('Unlocking the chat…') : tr('Setting up your private key. This takes a few seconds.'))}
            {error && (
              <button type="button" aria-label={tr('Close')} onClick={() => setError('')}>
                <X size={14} />
              </button>
            )}
          </p>
        )}

        {cancelled ? (
          <p className="py-3 text-center text-sm text-ink-500">{tr('This event was cancelled. The chat is read-only.')}</p>
        ) : (
          <>
            {options.length > 0 && (
              <ul className="chat-mentions" role="listbox" aria-label={tr('Mention someone')}>
                {options.map((op, j) => (
                  <li key={op.handle}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={j === pick}
                      className={j === pick ? 'is-on' : ''}
                      onMouseDown={(e) => {
                        e.preventDefault()
                        choose(op.handle)
                      }}
                    >
                      {op.kind === 'ai' ? (
                        <span className="chat-mention-ico"><Bot size={15} strokeWidth={1.9} /></span>
                      ) : op.kind === 'everyone' ? (
                        <span className="chat-mention-ico"><Users size={15} strokeWidth={1.9} /></span>
                      ) : (
                        <Avatar name={op.label} size={26} />
                      )}
                      <span className="min-w-0 flex-1 truncate">{op.label}</span>
                      <span className="text-xs text-ink-500">@{op.handle}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {replyTo && (
              <div className="chat-replying">
                <Reply size={16} className="shrink-0 text-accent-strong" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium text-ink-950">
                    {replyTo.author_id === me ? tr('Replying to yourself') : tr('Replying to {name}', { name: nameOf(replyTo.author_id) })}
                  </span>
                  <span className="block truncate text-xs text-ink-500">{preview(replyTo)}</span>
                </span>
                <button type="button" aria-label={tr('Cancel the reply')} onClick={() => setReplyTo(null)}>
                  <X size={16} />
                </button>
              </div>
            )}
            {ticket && (
              <p className="chat-note">
                <Ticket size={14} aria-hidden /> {tr('The next photo or file is marked as a ticket.')}
                <button type="button" aria-label={tr('Don\'t mark as a ticket')} onClick={() => setTicket(false)}>
                  <X size={14} />
                </button>
              </p>
            )}
            {busy && busy !== 'text' && <p className="chat-note">{tr('Locking and sending…')}</p>}

            {panel === 'tray' && <ChatTray type={tour.event_type} onPick={tray} pinnedCount={pins.length} canSend={canSend} hd={hd} />}
            {makingPoll && <PollMaker onCreate={sendPoll} onClose={() => setMakingPoll(false)} />}
            {panel === 'emoji' && <EmojiPicker onPick={typeIn} />}

            {recording ? (
              <div className="chat-compose">
                <button type="button" className="chat-tool text-urgent" aria-label={tr('Cancel the voice note')} onClick={() => recording.stop(false)}>
                  <Trash2 size={20} strokeWidth={1.8} />
                </button>
                <div className="chat-recording" role="status">
                  <span className="chat-rec-dot" aria-hidden />
                  {tr('Recording')} {Math.floor((now - recording.started) / 60000)}:
                  {String(Math.floor(((now - recording.started) / 1000) % 60)).padStart(2, '0')}
                  {held.current.down && (
                    <span className={`ml-2 text-xs ${slide ? 'text-urgent' : 'text-ink-500'}`}>
                      {slide ? tr('Let go to cancel') : tr('‹ Slide left to cancel · let go to send')}
                    </span>
                  )}
                </div>
                <button type="button" className="chat-send" aria-label={tr('Send the voice note')} onClick={() => recording.stop(true)}>
                  <SendHorizontal size={19} strokeWidth={2} />
                </button>
              </div>
            ) : (
              <div className="chat-compose">
                <button
                  type="button"
                  className={`chat-tool chat-plus ${panel === 'tray' ? 'is-open' : ''}`}
                  aria-label={panel === 'tray' ? tr('Close more') : tr('More: invite, costs, map, files…')}
                  aria-expanded={panel === 'tray'}
                  onClick={() => setPanel((p) => (p === 'tray' ? '' : 'tray'))}
                >
                  <Plus size={22} strokeWidth={2} />
                </button>
                {!typing && (
                  <>
                    <button type="button" className="chat-tool" aria-label={tr('Take a photo')} disabled={!canSend || Boolean(busy)} onClick={() => cameraRef.current?.click()}>
                      <Camera size={21} strokeWidth={1.8} />
                    </button>
                    <button type="button" className="chat-tool" aria-label={tr('Record a voice note: hold to record, let go to send')} disabled={!canSend || Boolean(busy)} style={{ touchAction: 'none' }} onContextMenu={(e) => e.preventDefault()} onPointerDown={micDown} onClick={(e) => { if (e.detail === 0) { held.current = { mode: 'tap', down: false }; void record() } }}>
                      <Mic size={21} strokeWidth={1.8} />
                    </button>
                  </>
                )}
                <div className="chat-input-wrap">
                  <textarea
                    ref={box}
                    rows={1}
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value.slice(0, 1500))
                      setCaret(e.target.selectionStart)
                      setPick(0)
                    }}
                    onFocus={() => setPanel((p) => (p === 'emoji' ? p : ''))}
                    onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
                    onKeyDown={onKey}
                    placeholder={canSend ? tr('Message') : tr('Setting up the chat…')}
                    aria-label={tr('Message')}
                    enterKeyHint="send"
                    className="chat-input"
                    disabled={!canSend}
                  />
                  <button
                    type="button"
                    className={`chat-emoji-btn ${panel === 'emoji' ? 'is-on' : ''}`}
                    aria-label={tr('Emoji')}
                    aria-expanded={panel === 'emoji'}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setPanel((p) => (p === 'emoji' ? '' : 'emoji'))}
                  >
                    <Smile size={20} strokeWidth={1.8} />
                  </button>
                </div>
                {typing ? (
                  <button
                    type="button"
                    className="chat-send"
                    aria-label={tr('Send')}
                    onMouseDown={(e) => e.preventDefault()} // keep the keyboard open
                    onClick={() => void sendText()}
                    disabled={Boolean(busy)}
                  >
                    <SendHorizontal size={19} strokeWidth={2} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="chat-quick-emoji"
                    aria-label={tr('Send {quickEmoji}', { quickEmoji })}
                    disabled={!canSend || Boolean(busy)}
                    onClick={() => void sendText(quickEmoji)}
                  >
                    {quickEmoji}
                  </button>
                )}
              </div>
            )}
          </>
        )}
        <input ref={photoRef} multiple type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => {
          void sendFiles(e.target.files)
          e.target.value = ''
        }} />
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void sendFile(f, 'image')
          e.target.value = ''
        }} />
        <input ref={fileRef} multiple type="file" accept={FILE_TYPES} hidden onChange={(e) => {
          if (e.target.files?.length) void sendFiles(e.target.files)
          else setTicket(false)
          e.target.value = ''
        }} />
      </div>

      {menuMsg && (
        <MessageMenu
          preview={preview(menuMsg)}
          pinned={Boolean(menuMsg.pinned_at) || pins.some((p) => p.id === menuMsg.id)}
          canCopy={menuMsg.kind === 'ai' || Boolean(opened[menuMsg.id]?.t)}
          canSave={Boolean(menuMsg.file_path)}
          canDelete={menuMsg.kind !== 'ai' && canDelete(menuMsg)}
          onAction={(a) => void menuAction(a)}
          onClose={() => setMenuFor(null)}
        />
      )}

      {pinnedOpen && (
        <Sheet title={tr('Pinned messages')} subtitle={tr('Anyone here can pin or unpin. Hold a message to pin it.')} onClose={() => onOpen(null)}>
          {pins.length === 0 ? (
            <p className="py-4 text-center text-sm text-ink-500">{tr('Nothing pinned yet.')}</p>
          ) : (
            <ul className="space-y-2">
              {pins.map((p) => (
                <li key={p.id}>
                  <button type="button" className="chat-pin-item" onClick={() => void jumpTo(p.id)}>
                    <Avatar name={nameOf(p.author_id)} photo={people.find((x) => x.id === p.author_id)?.photo} size={30} />
                    <span className="min-w-0 flex-1 text-left">
                      <span className="block text-xs font-medium text-ink-950">{nameOf(p.author_id)}</span>
                      <span className="block truncate text-sm text-ink-700">{preview(p)}</span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-ink-500" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Sheet>
      )}

    </div>
  )
}

/** Open the tour's lock (keys) once per tour screen; shares keys with new devices every 10 s while open. */
// eslint-disable-next-line react-refresh/only-export-components
export function useTourLock(tourId: string, me: string, memberCount: number) {
  const [lock, setLock] = useState<TourLock | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!tourId || !me) return
    let live = true
    openTour(tourId, me)
      .then(async (l) => {
        // one key check first: if someone left, the new key is made before anything is sent
        await l.sync().catch(() => {})
        if (live) setLock(l)
      })
      .catch(() => live && setError(tr('This browser cannot lock messages (private mode?). Try another browser.')))
    return () => {
      live = false
    }
  }, [tourId, me])
  // someone joined or left, or the key is still missing: sync again
  useEffect(() => {
    if (!lock) return
    void lock.sync().then(() => setTick((t) => t + 1))
    const t = window.setInterval(() => void lock.sync().then(() => setTick((x) => x + 1)), lock.version ? 10_000 : 3_000)
    return () => window.clearInterval(t)
  }, [lock, memberCount, lock?.version])
  return { lock, error, tick }
}
