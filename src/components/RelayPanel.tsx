// Relay Chain panel on a relay request's page.
//   open   -> the requester plans a chain (relay-plan Edge Function), sees who carries which part,
//             and asks them.
//   matched-> carriers say yes or no; then each hand-over is a QR handshake: whoever holds the item
//             shows a code, whoever receives it scans. Each carrier is paid at their hand-over.
//   done   -> delivered, with the chain kept as a record.
import { useCallback, useEffect, useState } from 'react'
import { Check, Package, Route as RouteIcon, X } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { clock, plural } from '../lib/format'
import { Button, Card, Notice } from './ui'
import { QrShow, handshakePayload } from './Qr'
import { GiveKudos } from './KudosParts'
import { ItemForm, ItemSummary, ReceiveWithProof, ReportTheft } from './RelayProof'
import type { Post, RelayHop } from '../types'
import { t } from '../lib/i18n'

type PlannedHop = {
  carrier_id: string
  name: string
  pickup_label: string
  drop_label: string
  pickup_at: string
  drop_at: string
}

// Calls the relay-plan function; its { error } message is shown if something fails.
async function planRelay(postId: string, confirm: boolean) {
  const { data, error } = await supabase.functions.invoke('relay-plan', {
    body: { post_id: postId, confirm },
  })
  if (error) {
    let message = 'Planning is not available right now. Try again.'
    try {
      const body = await (error as { context?: Response }).context?.json()
      if (body?.error) message = body.error
    } catch {
      /* keep the default */
    }
    throw new Error(message)
  }
  return data as { plan: { hops: PlannedHop[]; arrive_at: string } | null; reason?: string }
}

export function RelayPanel({
  post,
  me,
  onChanged,
}: {
  post: Post
  me: string
  onChanged: () => void
}) {
  const [hops, setHops] = useState<RelayHop[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<{ hops: PlannedHop[]; arrive_at: string } | null>(null)
  const [reason, setReason] = useState('')
  const [turn, setTurn] = useState<{ giver: string | null; receiver: string | null }>({
    giver: null,
    receiver: null,
  })
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isRequester = post.author_id === me

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('relay_hops')
      .select('*')
      .eq('post_id', post.id)
      .order('hop_no')
    const list = (data ?? []) as RelayHop[]
    setHops(list)
    const ids = list.map((h) => h.carrier_id)
    if (ids.length) {
      const { data: people } = await supabase.from('profiles').select('id, full_name').in('id', ids)
      setNames(Object.fromEntries((people ?? []).map((p) => [p.id, p.full_name])))
    }
    const { data: next } = await supabase.rpc('relay_next_handover', { p_post: post.id })
    const row = Array.isArray(next) ? next[0] : next
    setTurn({ giver: row?.giver ?? null, receiver: row?.receiver ?? null })
  }, [post.id])

  // live: carriers answering and hand-overs show up on every phone at once
  useEffect(() => {
    void load()
    const channel = supabase
      .channel(`relay:${post.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'relay_hops', filter: `post_id=eq.${post.id}` },
        () => {
          void load()
          onChanged()
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [post.id, load, onChanged])

  async function run(job: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await job()
    } catch (e) {
      setError(e instanceof Error ? e.message : errorText(e))
    }
    setBusy(false)
  }
  const rpc = (fn: string, args: Record<string, unknown>) =>
    run(async () => {
      const { error } = await supabase.rpc(fn, args)
      if (error) throw new Error(errorText(error))
      await load()
      onChanged()
    })

  const myHop = hops.find((h) => h.carrier_id === me)
  const itemAt = hops.find((h) => h.status === 'carrying')

  return (
    <div className="space-y-3">
      <Card className="p-4">
        <p className="flex items-center gap-2 text-[15px] font-medium text-ink-950">
          <RouteIcon size={18} strokeWidth={1.75} className="text-accent-strong" />
          {t('Relay Chain')}
        </p>
        <p className="mt-1 text-sm leading-5 text-ink-700">
          {t('From')} <b className="font-medium text-ink-950">{post.place_label || t('the pickup')}</b> {t('to')}{' '}
          <b className="font-medium text-ink-950">{post.dest_label || t('the drop-off')}</b>{t(', carried by people already going part of the way. Every hand-over is a QR handshake.')}
        </p>

        <ItemSummary post={post} />

        {/* the chain: planned (preview) or stored */}
        {(hops.length > 0 || preview) && (
          <ChainView
            stops={
              hops.length > 0
                ? hops.map((h) => ({
                    name: names[h.carrier_id] ?? 'Carrier',
                    from: h.pickup_label,
                    to: h.drop_label,
                    at: h.pickup_at,
                    status: h.status,
                    mine: h.carrier_id === me,
                  }))
                : preview!.hops.map((h) => ({
                    name: h.name,
                    from: h.pickup_label,
                    to: h.drop_label,
                    at: h.pickup_at,
                    status: 'plan' as const,
                    mine: false,
                  }))
            }
            current={itemAt ? itemAt.hop_no : 0}
          />
        )}
        {reason && <p className="mt-3 text-sm text-ink-500">{reason}</p>}
      </Card>

      {error && <Notice>{error}</Notice>}

      {post.relay_frozen && post.status === 'matched' && (
        <Notice tone="caution">
          {t('This relay is frozen. The admins are looking at it, and nobody is paid until they decide.')}
        </Notice>
      )}

      {/* requester: describe the item first (what, worth, photo) */}
      {post.status === 'open' && isRequester && post.has_dest && !post.item_photo && (
        <ItemForm post={post} onDone={onChanged} />
      )}

      {/* requester: plan and ask */}
      {post.status === 'open' && isRequester && post.item_photo && (
        <Card className="p-4">
          {!post.has_dest ? (
            <Notice tone="caution">
              {t('This relay has no drop-off. Post it again with “Deliver to”.')}
            </Notice>
          ) : preview ? (
            <>
              <p className="text-sm text-ink-700">
                {t('Arrives around')}{' '}
                <b className="font-medium text-ink-950">{clock(preview.arrive_at)}</b> {t('with')}{' '}
                {plural(preview.hops.length, 'carrier')}{t('. Each carrier earns Shabash points at their hand-over.')}
              </p>
              <Button
                className="mt-3 w-full"
                busy={busy}
                onClick={() =>
                  run(async () => {
                    await planRelay(post.id, true)
                    setPreview(null)
                    await load()
                    onChanged()
                  })
                }
              >
                {t('Ask these carriers')}
              </Button>
            </>
          ) : (
            <Button
              className="w-full"
              busy={busy}
              onClick={() =>
                run(async () => {
                  const res = await planRelay(post.id, false)
                  setPreview(res.plan)
                  setReason(res.plan ? '' : (res.reason ?? 'No chain found.'))
                })
              }
            >
              {t('Plan the relay')}
            </Button>
          )}
        </Card>
      )}

      {/* carrier: answer */}
      {post.status === 'matched' && myHop?.status === 'asked' && (
        <Card className="p-4">
          <p className="text-sm text-ink-700">
            {t('Carry it from')} <b className="font-medium text-ink-950">{myHop.pickup_label}</b> {t('to')}{' '}
            <b className="font-medium text-ink-950">{myHop.drop_label}</b> {t('around')}{' '}
            {clock(myHop.pickup_at)}{t('. You earn')} {myHop.credits} {t('Shabash points at the hand-over.')}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              kind="secondary"
              busy={busy}
              onClick={() => rpc('decline_relay_hop', { p_hop: myHop.id })}
            >
              <X size={16} strokeWidth={1.75} /> {t('Not this time')}
            </Button>
            <Button busy={busy} onClick={() => rpc('accept_relay_hop', { p_hop: myHop.id })}>
              <Check size={16} strokeWidth={1.75} /> {t('I\'ll carry it')}
            </Button>
          </div>
        </Card>
      )}

      {/* waiting for everyone to say yes */}
      {post.status === 'matched' &&
        hops.some((h) => h.status === 'asked') &&
        myHop?.status !== 'asked' && (
          <Notice tone="info">
            {t('Waiting for every carrier to say yes. You\'ll see it here live.')}
          </Notice>
        )}

      {/* hand-over: holder shows a code, receiver scans */}
      {post.status === 'matched' && !post.relay_frozen && turn.giver === me && (
        <Card className="p-4">
          <p className="text-[15px] font-medium text-ink-950">{t('Hand it over')}</p>
          <p className="mt-1 text-sm text-ink-700">
            {t('Show this to')}{' '}
            {turn.receiver === post.author_id
              ? t('the requester')
              : (names[turn.receiver ?? ''] ?? t('the next carrier'))}{' '}
            {t('when you meet.')}
          </p>
          {code ? (
            <div className="mt-3">
              <QrShow payload={handshakePayload(post.id, code)} code={code} />
            </div>
          ) : (
            <Button
              className="mt-3 w-full"
              busy={busy}
              onClick={() =>
                run(async () => {
                  const { data, error } = await supabase.rpc('relay_handover_code', {
                    p_post: post.id,
                  })
                  if (error) throw new Error(errorText(error))
                  setCode(String(data))
                })
              }
            >
              {t('Show hand-over code')}
            </Button>
          )}
        </Card>
      )}
      {post.status === 'matched' && !post.relay_frozen && turn.receiver === me && (
        <Card className="p-4">
          <p className="flex items-center gap-2 text-[15px] font-medium text-ink-950">
            <Package size={18} strokeWidth={1.75} className="text-accent-strong" />
            {t('Receive it')}
          </p>
          <p className="mt-1 mb-3 text-sm text-ink-700">
            {t('Scan the code on their phone when you have the item, then photograph it.')}
          </p>
          <ReceiveWithProof
            post={post}
            onDone={() => {
              void load()
              onChanged()
            }}
          />
        </Card>
      )}

      {post.status === 'matched' && !post.relay_frozen && (isRequester || myHop) && (
        <ReportTheft post={post} onDone={onChanged} />
      )}

      {post.status === 'done' && (
        <Notice tone="info">
          {t('Delivered with')} {plural(hops.length + 1, 'QR hand-over')}{t('. Each carrier earned Shabash points when they handed it on.')}
        </Notice>
      )}
      {post.status === 'done' &&
        isRequester &&
        hops.map((h) => (
          <GiveKudos
            key={h.id}
            postId={post.id}
            to={h.carrier_id}
            helperName={(names[h.carrier_id] ?? 'your carrier').split(' ')[0]}
          />
        ))}
    </div>
  )
}

// The chain as a vertical timeline: a dot per hand-over point, a line per carrier.
// The line of the hop that is moving right now pulses.
function ChainView({
  stops,
  current,
}: {
  stops: {
    name: string
    from: string
    to: string
    at: string
    status: RelayHop['status'] | 'plan'
    mine: boolean
  }[]
  current: number
}) {
  const label = {
    plan: 'Planned',
    asked: 'Asked',
    accepted: 'Said yes',
    carrying: 'Carrying now',
    delivered: 'Handed over',
  }
  return (
    <ol className="mt-4">
      {stops.map((s, i) => (
        <li key={i} className="relative pl-7 pb-4 last:pb-0">
          {/* line to the next stop */}
          <span
            className={`absolute left-[7px] top-4 bottom-0 w-0.5 rounded-full ${
              current === i + 1
                ? 'relay-moving bg-accent ring-1 ring-ink-950/60'
                : s.status === 'delivered'
                  ? 'bg-accent ring-1 ring-ink-950/60'
                  : 'bg-ink-300/60'
            }`}
            aria-hidden
          />
          <span
            className={`absolute left-0 top-1 size-4 rounded-full border-2 ${
              s.status === 'delivered' || current === i + 1
                ? 'border-accent-strong bg-accent'
                : 'border-ink-300 bg-surface'
            }`}
            aria-hidden
          />
          <p className="text-sm text-ink-950">
            <span className="font-medium">{s.name}</span>
            {s.mine && <span className="text-accent-strong"> {t('(you)')}</span>} · {s.from} → {s.to}
          </p>
          <p className="text-xs text-ink-500">
            {t('around')} {clock(s.at)} · {label[s.status]}
          </p>
        </li>
      ))}
    </ol>
  )
}
