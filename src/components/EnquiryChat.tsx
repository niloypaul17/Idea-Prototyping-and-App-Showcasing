// The private chat of one to-let enquiry: one person asking about one ad, and the person who posted it.
// The first bubble is the note sent with the enquiry; messages after it arrive live (Supabase Realtime).
// Plain text kept in the database behind row rules, so only the two of them can read it. It is not
// end-to-end locked like the tour chat, and the text below says so. Rules: supabase/migrations/20261227091000_to_let_chat_phone.sql
import { useCallback, useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { timeAgo } from '../lib/format'
import { t } from '../lib/i18n'

type Msg = { id: string; sender_id: string; body: string; created_at: string }

export function EnquiryChat({ applicationId, me, applicantId, firstNote, firstAt, otherName, open }: {
  applicationId: string
  me: string
  applicantId: string
  firstNote: string
  firstAt: string
  otherName: string
  /** false when the ad is closed: read only */
  open: boolean
}) {
  const [list, setList] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const end = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    const { data } = await supabase.from('application_messages').select('id, sender_id, body, created_at').eq('application_id', applicationId).order('created_at', { ascending: true }).limit(300)
    setList((data as Msg[] | null) ?? [])
  }, [applicationId])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    const ch = supabase
      .channel(`enquiry-${applicationId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'application_messages', filter: `application_id=eq.${applicationId}` }, (e) => {
        const m = e.new as Msg
        setList((l) => (l.some((x) => x.id === m.id) ? l : [...l, m]))
      })
      .subscribe()
    return () => void supabase.removeChannel(ch)
  }, [applicationId, load])
  useEffect(() => end.current?.scrollIntoView({ block: 'nearest' }), [list.length])

  async function send() {
    const body = text.trim()
    if (!body || busy) return
    setBusy(true)
    setError('')
    const { error: e } = await supabase.rpc('send_listing_message', { p_application: applicationId, p_body: body })
    setBusy(false)
    if (e) return setError(errorText(e))
    setText('')
    void load() // the live update may arrive after this; the list de-duplicates by id
  }

  const bubbles: Msg[] = [
    ...(firstNote ? [{ id: 'first', sender_id: applicantId, body: firstNote, created_at: firstAt }] : []),
    ...list,
  ]
  return (
    <div>
      <div className="max-h-[320px] space-y-2 overflow-y-auto rounded-[12px] bg-ink-100/60 p-3" role="log" aria-label={t('Chat with {otherName}', { otherName })}>
        {bubbles.length === 0 && <p className="text-sm text-ink-500">{t('No messages yet.')}</p>}
        {bubbles.map((m) => {
          const mine = m.sender_id === me
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-[14px] px-3 py-2 text-[15px] leading-5 ${mine ? 'bg-accent text-on-accent' : 'bg-surface text-ink-950'}`}>
                <p className="break-words whitespace-pre-line">{m.body}</p>
                <p className={`mt-0.5 text-[11px] ${mine ? 'text-on-accent/70' : 'text-ink-500'}`}>{timeAgo(m.created_at)}</p>
              </div>
            </div>
          )
        })}
        <div ref={end} />
      </div>
      {open ? (
        <form
          className="mt-2 flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <label className="sr-only" htmlFor={`enq-${applicationId}`}>{t('Message to')} {otherName}</label>
          <textarea
            id={`enq-${applicationId}`}
            value={text}
            rows={1}
            maxLength={1000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
            placeholder={t('Write a message')}
            className="min-h-11 flex-1 resize-none rounded-[12px] border border-ink-300 bg-surface px-3 py-2.5 text-[15px] text-ink-950"
          />
          <button type="submit" disabled={busy || !text.trim()} aria-label={t('Send')} className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-accent text-on-accent disabled:opacity-40">
            <Send size={18} aria-hidden />
          </button>
        </form>
      ) : (
        <p className="mt-2 text-xs text-ink-500">{t('This ad is closed, so the chat is read only.')}</p>
      )}
      {error && <p role="alert" className="mt-1 text-xs text-urgent">{error}</p>}
      <p className="mt-2 text-xs text-ink-500">{t('Only you and')} {otherName} {t('can read this chat. It is kept by Haatmilao and is not end-to-end locked, so do not send passwords or bank details.')}</p>
    </div>
  )
}
