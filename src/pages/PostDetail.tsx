import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { BadgeCheck, CircleCheck, ImagePlus, Send, Share2, SquarePen, Star } from 'lucide-react'
import imageCompression from 'browser-image-compression'
import { PUBLIC_PROFILE, supabase, errorText } from '../lib/supabase'
import { useGoUp } from '../lib/trail'
import { ReportButton } from '../components/ReportSheet'
import { useSession } from '../hooks/useSession'
import { CATEGORIES } from '../lib/categories'
import { clock, timeAgo } from '../lib/format'
import { MapView } from '../components/MapView'
import { RouteLine } from '../components/RouteLine'
import { QrScan, QrShow, handshakePayload } from '../components/Qr'
import { Avatar, BackButton, Button, Card, Notice, Spinner, LoadFailed } from '../components/ui'
import { RelayPanel } from '../components/RelayPanel'
import { ShareAfter } from '../components/ShareAfter'
import { SpotShare } from '../components/SpotShare'
import { GiveKudos } from '../components/KudosParts'
import { Translate } from '../components/Translate'
import type { LatLng, Message, Post, PublicProfile, Suggestion } from '../types'
import { num, t as tr } from '../lib/i18n'

// One request from start to finish: open -> matched (chat + QR handshake) -> done (rating).
export default function PostDetail() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const { session, refresh } = useSession()
  const up = useGoUp()
  const me = session?.user.id
  const [post, setPost] = useState<Post | null>(null)
  const [people, setPeople] = useState<Record<string, PublicProfile>>({})
  const [exact, setExact] = useState<LatLng | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('posts').select('*').eq('id', id).single()
    if (error || !data) {
      const gone = error?.code === 'PGRST116' // the database answered: there is none
      setError(gone ? tr('This request is not available. It may be in a community you have not joined.') : errorText(error))
      setLoading(false)
      return
    }
    setPost(data)
    const ids = [data.author_id, data.requester_id, data.helper_id].filter(Boolean) as string[]
    const [{ data: profiles }, { data: loc }] = await Promise.all([
      supabase.from('profiles').select(PUBLIC_PROFILE).in('id', ids),
      // RLS returns the exact spot only to the author and to people the author shared it with
      supabase.from('post_locations').select('lat, lng').eq('post_id', id).maybeSingle(),
    ])
    setPeople(Object.fromEntries((profiles ?? []).map((p) => [p.id, p])))
    setExact(loc ?? null)
    setLoading(false)
  }, [id])

  // Live status: accept, handshake and cancel show up instantly on both phones.
  useEffect(() => {
    void load()
    const channel = supabase
      .channel(`post:${id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'posts', filter: `id=eq.${id}` },
        () => {
          void load()
          void refresh()
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [id, load, refresh])

  async function call(fn: string, args: Record<string, unknown>) {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) {
      setError(errorText(error))
      return false
    }
    await load()
    void refresh()
    return true
  }

  if (loading)
    return (
      <div className="page pb-8 md:pt-4">
        <header className="px-2 pt-3"><BackButton /></header>
        <div className="pc-cols space-y-4 px-4"><Spinner shape="post" rows={2} /></div>
      </div>
    )
  if (!post)
    return (
      <div className="space-y-3 p-4">
        <BackButton />
        <LoadFailed error={error} again={() => (setLoading(true), setError(''), void load())} />
      </div>
    )

  const cat = CATEGORIES[post.category]
  const Icon = cat.icon
  const author = people[post.author_id]
  const isAuthor = post.author_id === me
  const isRequester = post.requester_id === me
  const isHelper = post.helper_id === me
  const isParticipant = isAuthor || isRequester || isHelper
  const partnerId = isRequester ? post.helper_id : post.requester_id
  const partner = partnerId ? people[partnerId] : undefined
  // a relay "ask" is carried by a chain of people, so it gets its own panel
  const isRelay = post.category === 'relay' && post.type === 'ask' && post.has_dest

  return (
    <div className="page pb-8 md:pt-4">
      <header className="flex items-center gap-2 px-2 pt-3">
        <BackButton />
        <span className="text-sm text-ink-500">{tr(cat.label)}</span>
        <span className="ml-auto flex items-center">
          {post.status === 'open' && isAuthor && (
            <ShareAfter auto="new" className="flex size-11 items-center justify-center rounded-[10px] text-ink-700 hover:bg-ink-100" item={{ event: { kind: 'help', ref: post.id, title: post.title }, title: post.title, words: post.type === 'offer' ? tr('I can help with this: {title}', { title: post.title }) : tr('Can you help? {title}', { title: post.title }) }}>
              <SquarePen size={18} strokeWidth={1.5} aria-label={tr('Share it in a post or story')} />
            </ShareAfter>
          )}
          {post.status === 'open' && (
            <button
              className="flex size-11 items-center justify-center rounded-[10px] text-ink-700 hover:bg-ink-100"
              aria-label={tr('Share')}
              onClick={() => navigator.share?.({ title: post.title, url: window.location.href })}
            >
              <Share2 size={18} strokeWidth={1.5} />
            </button>
          )}
          <ReportButton
            kind="post"
            target={post.id}
            targetUser={post.author_id}
            targetName={author?.full_name}
            look="bar"
            onBlocked={up}
          />
        </span>
      </header>

      <div className="rise-in pc-cols space-y-4 px-4 pt-1">
        {post.hidden_at && (
          <Notice tone="caution">
            {tr('An admin hid this request after a report. Only you and your partner can still see it.')}
          </Notice>
        )}
        <section>
          <div className="flex gap-3">
            <span
              className={`flex size-11 shrink-0 items-center justify-center rounded-[10px] ${post.urgency === 'high' ? 'bg-urgent-tint text-urgent' : 'bg-ink-100 text-ink-700'}`}
            >
              <Icon size={18} strokeWidth={1.5} />
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="text-[20px] font-semibold leading-7 tracking-tight text-ink-950">
                {post.title}
              </h1>
              <p className="mt-1 text-sm text-ink-500">
                {post.type === 'offer' ? tr('Offered') : tr('Asked')} {tr('by')} {author?.full_name ?? tr('someone')} ·{' '}
                {timeAgo(post.created_at)}
                {post.place_label && ` · ${post.place_label}`}
              </p>
            </div>
          </div>
          {post.body && <p className="mt-3 text-base leading-6 text-ink-700">{post.body}</p>}
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              ['Shabash points', `+${num(post.credits)}`],
              ['Minutes', num(post.minutes)],
              ['Status', statusLabel(post.status)],
            ].map(([k, v]) => (
              <div key={k as string} className="rounded-2xl bg-surface/70 px-2 py-2.5">
                <dt className="text-xs text-ink-500">{tr(k)}</dt>
                <dd className="mt-0.5 text-[15px] font-medium tabular-nums text-ink-950">
                  {v}
                </dd>
              </div>
            ))}
          </dl>
          {post.tags.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-1.5">
              {post.tags.map((t) => (
                <span
                  key={t}
                  className="tabular-nums rounded-md bg-ink-100 px-2 py-0.5 text-xs text-ink-700"
                >
                  {t}
                </span>
              ))}
            </p>
          )}
        </section>

        {post.study_hint && isRequester && post.status !== 'done' && (
          <div className="rounded-2xl bg-accent-tint p-4 text-sm leading-5 text-accent-strong">
            <span className="font-medium">{tr('Hint while you wait:')} </span>
            {post.study_hint}
          </div>
        )}

        <div className="overflow-hidden rounded-2xl">
          <MapView
            center={exact ?? { lat: post.approx_lat, lng: post.approx_lng }}
            zoom={16}
            posts={exact ? [] : [post]}
            exact={exact}
            className="h-44"
          />
        </div>
        {!exact && (
          <p className="-mt-2 text-xs text-ink-500">
            {post.meet_label ? tr('Meeting point: {meet_label}. ', { meet_label: post.meet_label }) : ''}
            {isAuthor
              ? tr('Your exact spot is hidden from everyone.')
              : tr('The exact spot stays private until the person who posted shares it with you.')}
          </p>
        )}
        {isAuthor && me && <SpotShare post={post} me={me} onChanged={load} />}

        {error && <Notice>{error}</Notice>}

        {isRelay && me && <RelayPanel post={post} me={me} onChanged={load} />}
        {isRelay && post.status === 'open' && isAuthor && (
          <Button
            kind="danger"
            className="w-full"
            busy={busy}
            onClick={() => call('cancel_post', { p_post: post.id })}
          >
            {tr('Cancel request')}
          </Button>
        )}

        {/* OPEN */}
        {!isRelay && post.status === 'open' && isAuthor && (
          <>
            <Suggestions postId={post.id} />
            <Button
              kind="danger"
              className="w-full"
              busy={busy}
              onClick={() => call('cancel_post', { p_post: post.id })}
            >
              {tr('Cancel request')}
            </Button>
          </>
        )}
        {!isRelay && post.status === 'open' && !isAuthor && (
          <Card className="p-4">
            <p className="text-sm leading-5 text-ink-700">
              {post.type === 'ask'
                ? tr('You earn +{credits} Shabash points after the QR handshake.', { credits: post.credits })
                : tr('{v1} earns +{credits} Shabash points after the QR handshake.', { v1: author?.full_name ?? 'They', credits: post.credits })}
            </p>
            <Button
              className="mt-3 w-full"
              busy={busy}
              onClick={() =>
                call('accept_post', { p_post: post.id, p_via: params.get('via') ?? 'browse' })
              }
            >
              {post.type === 'ask' ? tr('I can help') : tr('Yes, I need this')}
            </Button>
          </Card>
        )}

        {/* MATCHED */}
        {!isRelay && post.status === 'matched' && isParticipant && partner && (
          <>
            <Card className="flex items-center gap-3 p-4">
              <Avatar name={partner.full_name} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-[15px] font-medium text-ink-950">
                  {partner.full_name}
                  {partner.verified && (
                    <BadgeCheck
                      size={16}
                      strokeWidth={1.5}
                      className="text-accent-strong"
                      aria-label={tr('Verified')}
                    />
                  )}
                </p>
                <p className="text-xs text-ink-500">
                  {isHelper ? tr('You are helping') : tr('Is helping you')} {tr('· matched')}{' '}
                  {post.matched_at ? clock(post.matched_at) : ''}
                </p>
              </div>
              <ReportButton kind="user" target={partner.id} targetUser={partner.id} targetName={partner.full_name} />
            </Card>
            <Handshake
              post={post}
              isHelper={isHelper}
              busy={busy}
              onConfirm={(code) => call('confirm_handshake', { p_post: post.id, p_code: code })}
            />
            <Chat postId={post.id} me={me!} people={people} />
            <Button
              kind="quiet"
              className="w-full"
              busy={busy}
              onClick={() => call('cancel_post', { p_post: post.id })}
            >
              {isAuthor ? tr('Cancel this help') : tr('Step back')}
            </Button>
          </>
        )}

        {/* DONE */}
        {!isRelay && post.status === 'done' && (
          <>
            <Card className="flex items-start gap-3 p-4">
              <CircleCheck size={20} strokeWidth={1.5} className="mt-0.5 text-accent-strong" />
              <div className="text-sm leading-5 text-ink-700">
                <p className="text-[15px] font-medium text-ink-950">{tr('Done with a QR handshake')}</p>
                {post.done_at && tr('Confirmed at {v1}. ', { v1: clock(post.done_at) })}
                +{post.credits} {tr('Shabash points for')}{' '}
                {people[post.helper_id ?? '']?.full_name ?? tr('the helper')}.
              </div>
            </Card>
            {isRequester && partner && (
              <GiveKudos postId={post.id} helperName={partner.full_name.split(' ')[0]} />
            )}
            {isParticipant && partner && (
              <Rating postId={post.id} partnerName={partner.full_name} />
            )}
            {isParticipant && <Chat postId={post.id} me={me!} people={people} readOnly />}
          </>
        )}

        {post.status === 'cancelled' && <Notice tone="info">{tr('This request was cancelled.')}</Notice>}
      </div>
    </div>
  )
}

function statusLabel(s: Post['status']) {
  return tr({ open: 'Still open', matched: 'Matched', done: 'Done', cancelled: 'Closed' }[s])
}

// Ranked helpers from the on-the-way matching function in the database.
function Suggestions({ postId }: { postId: string }) {
  const [rows, setRows] = useState<Suggestion[] | null>(null)
  useEffect(() => {
    supabase.rpc('suggest_helpers', { p_post: postId }).then(({ data }) => setRows(data ?? []))
  }, [postId])

  return (
    <Card className="p-4">
      <p className="text-[15px] font-medium text-ink-950">{tr('People who can reach you')}</p>
      <p className="mt-0.5 text-xs text-ink-500">
        {tr('Ranked by time to reach you, detour, skills, rating and verification')}
      </p>
      {rows === null ? (
        <Spinner label={tr('Matching')} />
      ) : rows.length === 0 ? (
        <p className="mt-3 text-sm leading-5 text-ink-500">
          {tr('No one on the way yet. Your request is live for your community and for people passing by.')}
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {rows.map((s) => (
            <li key={s.user_id} className="flex gap-3">
              <Avatar name={s.full_name} size={36} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-sm font-medium text-ink-950">
                  {s.full_name}
                  {s.verified && (
                    <BadgeCheck
                      size={15}
                      strokeWidth={1.5}
                      className="text-accent-strong"
                      aria-label={tr('Verified')}
                    />
                  )}
                  {s.rating && (
                    <span className="ml-1 inline-flex items-center gap-0.5 text-xs font-normal tabular-nums text-ink-500">
                      <Star size={12} strokeWidth={1.5} aria-label={tr('rating')} /> {s.rating}
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-sm leading-5 text-ink-500">{s.reason}</p>
                <div className="mt-1">
                  <RouteLine
                    minutes={s.eta_min}
                    label={s.via === 'on_the_way' ? tr('on their way') : tr('nearby')}
                  />
                </div>
              </div>
              <span className="text-xs tabular-nums text-ink-300">
                {Math.round(s.score)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// The helper shows a QR; the requester scans it. Only then does the help count.
function Handshake({
  post,
  isHelper,
  busy,
  onConfirm,
}: {
  post: Post
  isHelper: boolean
  busy: boolean
  onConfirm: (code: string) => void
}) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  async function show() {
    setError('')
    const { data, error } = await supabase.rpc('start_handshake', { p_post: post.id })
    if (error) setError(errorText(error))
    else setCode(data)
  }

  return (
    <Card className="p-4">
      <p className="text-[15px] font-medium text-ink-950">{tr('QR handshake')}</p>
      <p className="mt-0.5 text-sm leading-5 text-ink-500">
        {isHelper
          ? tr('When you meet, show this code. Their scan confirms the help and earns you Shabash points.')
          : tr('When you meet, scan your helper’s code. That confirms the help and earns them Shabash points.')}
      </p>
      <div className="mt-4">
        {isHelper ? (
          code ? (
            <div className="space-y-3">
              <QrShow payload={handshakePayload(post.id, code)} code={code} />
              <p className="text-center text-xs text-ink-500">{tr('Valid for 10 minutes')}</p>
              <Button kind="secondary" className="w-full" onClick={show}>
                {tr('New code')}
              </Button>
            </div>
          ) : (
            <Button className="w-full" onClick={show}>
              {tr('Show my code')}
            </Button>
          )
        ) : (
          <QrScan busy={busy} onCode={(c) => onConfirm(c)} />
        )}
      </div>
      {error && <p className="mt-2 text-sm text-urgent">{error}</p>}
    </Card>
  )
}

// Chat for the two people in a match, live through Supabase Realtime. Photos are compressed first.
function Chat({
  postId,
  me,
  people,
  readOnly,
}: {
  postId: string
  me: string
  people: Record<string, PublicProfile>
  readOnly?: boolean
}) {
  const [messages, setMessages] = useState<Message[]>([])
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    supabase
      .from('messages')
      .select('*')
      .eq('post_id', postId)
      .order('created_at')
      .then(({ data }) => setMessages(data ?? []))
    const channel = supabase
      .channel(`chat:${postId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `post_id=eq.${postId}` },
        (payload) =>
          setMessages((m) =>
            m.some((x) => x.id === payload.new.id) ? m : [...m, payload.new as Message],
          ),
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [postId])

  // Private photos: get short-lived signed links.
  useEffect(() => {
    const missing = messages.filter((m) => m.image_path && !photos[m.image_path])
    if (!missing.length) return
    supabase.storage
      .from('chat-photos')
      .createSignedUrls(
        missing.map((m) => m.image_path!),
        3600,
      )
      .then(({ data }) => {
        if (!data) return
        const links: Record<string, string> = {}
        for (const d of data) if (d.path && d.signedUrl) links[d.path] = d.signedUrl
        setPhotos((p) => ({ ...p, ...links }))
      })
  }, [messages, photos])

  // a block body: newer Chrome returns a Promise from scrollIntoView, and an effect must return nothing
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages.length])

  async function send(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setSending(true)
    const { error } = await supabase.from('messages').insert({ post_id: postId, body: text.trim() })
    setSending(false)
    if (error) setError(errorText(error))
    else setText('')
  }

  async function sendPhoto(file: File) {
    setSending(true)
    setError('')
    try {
      // Shrink to ~600 KB before upload: saves the user's mobile data and our free storage.
      const small = await imageCompression(file, {
        maxSizeMB: 0.6,
        maxWidthOrHeight: 1920,
        // on the page itself: the library's worker mode downloads its code from a public CDN at run time,
        // which our Content-Security-Policy blocks (and we don't load outside code). Photos are small anyway.
        useWebWorker: false,
      })
      const path = `${postId}/${crypto.randomUUID()}.jpg`
      const up = await supabase.storage
        .from('chat-photos')
        .upload(path, small, { contentType: 'image/jpeg' })
      if (up.error) throw up.error
      const { error } = await supabase
        .from('messages')
        .insert({ post_id: postId, image_path: path })
      if (error) throw error
    } catch (e) {
      setError(errorText(e))
    } finally {
      setSending(false)
    }
  }

  return (
    <Card className="p-4">
      <p className="text-[15px] font-medium text-ink-950">{tr('Chat')}</p>
      <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
        {messages.length === 0 && (
          <p className="text-sm text-ink-500">{tr('Say where you are, or send a photo of the spot.')}</p>
        )}
        {messages.map((m) => {
          const mine = m.sender_id === me
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-3 py-2 text-[15px] leading-5 ${mine ? 'bg-accent text-on-accent' : 'bg-ink-100 text-ink-900'}`}
              >
                {!mine && (
                  <p className="-mr-1 mb-0.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-500">
                    {people[m.sender_id]?.full_name}
                    <ReportButton
                      kind="message"
                      target={m.id}
                      targetUser={m.sender_id}
                      targetName={people[m.sender_id]?.full_name}
                      look="icon"
                    />
                  </p>
                )}
                {m.image_path &&
                  (photos[m.image_path] ? (
                    <img
                      src={photos[m.image_path]}
                      alt={tr('Photo in chat')}
                      className="mb-1 max-h-56 rounded-lg"
                    />
                  ) : (
                    <span className="block h-32 w-40 animate-pulse rounded-lg bg-black/10" />
                  ))}
                {m.body}
                {!mine && m.body && <Translate text={m.body} />}
                <p
                  className={`tabular-nums mt-0.5 text-right text-xs ${mine ? 'text-white/90' : 'text-ink-500'}`}
                >
                  {clock(m.created_at)}
                </p>
              </div>
            </div>
          )
        })}
        <div ref={endRef} />
      </div>
      {error && <p className="mt-2 text-sm text-urgent">{error}</p>}
      {!readOnly && (
        <form onSubmit={send} className="mt-3 flex gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && sendPhoto(e.target.files[0])}
          />
          <Button
            kind="secondary"
            type="button"
            className="w-12 shrink-0 px-0"
            onClick={() => fileRef.current?.click()}
            aria-label={tr('Send a photo')}
          >
            <ImagePlus size={18} strokeWidth={1.5} />
          </Button>
          <input
            className="hairline h-12 min-w-0 flex-1 rounded-[12px] bg-surface/80 px-3 text-base focus:border-accent-strong focus:outline-none"
            placeholder={tr('Message')}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Button type="submit" className="w-12 shrink-0 px-0" busy={sending} aria-label={tr('Send')}>
            {!sending && <Send size={18} strokeWidth={1.5} />}
          </Button>
        </form>
      )}
    </Card>
  )
}

function Rating({ postId, partnerName }: { postId: string; partnerName: string }) {
  const [stars, setStars] = useState(0)
  const [comment, setComment] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [error, setError] = useState('')
  const { session } = useSession()

  useEffect(() => {
    supabase
      .from('ratings')
      .select('id')
      .eq('post_id', postId)
      .eq('rater_id', session?.user.id ?? '')
      .then(({ data }) => data?.length && setState('done'))
  }, [postId, session])

  if (state === 'done')
    return <p className="text-center text-sm text-ink-500">{tr('Thanks for rating')} {partnerName}.</p>

  return (
    <Card className="p-4">
      <p className="text-[15px] font-medium text-ink-950">{tr('Rate')} {partnerName}</p>
      <div className="mt-2 flex gap-1" role="radiogroup" aria-label={tr('Stars')}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            role="radio"
            aria-checked={stars === n}
            aria-label={tr('{n} stars', { n })}
            onClick={() => setStars(n)}
            className="flex size-11 items-center justify-center rounded-[10px] hover:bg-ink-100"
          >
            <Star
              size={22}
              strokeWidth={1.5}
              className={n <= stars ? 'fill-accent-strong text-accent-strong' : 'text-ink-300'}
            />
          </button>
        ))}
      </div>
      <input
        className="hairline mt-2 h-12 w-full rounded-[12px] bg-surface/80 px-3 text-base focus:border-accent-strong focus:outline-none"
        placeholder={tr('A word about the help (optional)')}
        maxLength={280}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      {error && <p className="mt-2 text-sm text-urgent">{error}</p>}
      <Button
        className="mt-3 w-full"
        disabled={!stars}
        busy={state === 'busy'}
        onClick={async () => {
          setState('busy')
          const { error } = await supabase.rpc('rate_partner', {
            p_post: postId,
            p_stars: stars,
            p_comment: comment,
          })
          if (error) {
            setError(errorText(error))
            setState('idle')
          } else setState('done')
        }}
      >
        {tr('Send rating')}
      </Button>
    </Card>
  )
}
