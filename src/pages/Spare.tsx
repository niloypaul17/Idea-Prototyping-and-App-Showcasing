// Spare Minutes: "I have 15 minutes here".
//  1. Pick how long you have. The open asks you can walk to, do and walk back from in that time
//     appear, nearest first (fitSpareMinutes in src/lib/spare.ts, unit-tested).
//  2. Quick questions about places nearby ("Is the library full?"): answer in one line.
//     Answers fade as they get older, and questions close after 3 hours: a live pulse of the place.
//  3. Ask your own quick question about a place.
// Rules (answer once, not your own, max 5 open questions): migration 20261204130000_spare_minutes.sql
import { NeedCommunity } from '../components/NeedCommunity'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { MapPin, MessageCircleQuestion, Send, Timer } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { ReportButton } from '../components/ReportSheet'
import { useSession } from '../hooks/useSession'
import { useOpenPosts } from '../hooks/usePosts'
import { currentPosition, DEFAULT_CENTER, distanceM, formatDistance } from '../lib/geo'
import { SPARE_CHOICES, fitSpareMinutes } from '../lib/spare'
import { timeAgo } from '../lib/format'
import { PostCard } from '../components/PostCard'
import { Button, Card, EmptyState, Field, LoadFailed, Notice, PageHeader, Spinner, inputClass } from '../components/ui'
import type { LatLng } from '../types'
import { num, t as tr } from '../lib/i18n'

type Question = {
  id: string
  asked_by: string
  place_label: string
  lat: number
  lng: number
  question: string
  created_at: string
  place_answers: { id: string; answered_by: string; answer: string; created_at: string }[]
}

const TEMPLATES = [
  'Is it open now?',
  'Is it crowded?',
  'Is there a long queue?',
  'Is the road flooded?',
]
const QUICK_ANSWERS = ['Yes', 'No', 'Quiet now', 'Very busy']

// older answers fade: fresh (< 30 min) full, then lighter, so the newest state stands out
const fade = (iso: string) => {
  const min = (Date.now() - new Date(iso).getTime()) / 60000
  return min < 30 ? 1 : min < 90 ? 0.75 : 0.5
}

export default function Spare() {
  const { session, circle } = useSession()
  const me = session?.user.id ?? ''
  const [spare, setSpare] = useState<number>(15)
  const [here, setHere] = useState<LatLng | null>(null)
  const { posts } = useOpenPosts(circle?.id)
  const [questions, setQuestions] = useState<Question[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    currentPosition()
      .then(setHere)
      .catch(() =>
        setHere(
          circle?.center_lat != null
            ? { lat: circle.center_lat, lng: circle.center_lng! }
            : DEFAULT_CENTER,
        ),
      )
  }, [circle])

  const loadQuestions = useCallback(async () => {
    if (!circle) return
    const { data, error } = await supabase
      .from('place_questions')
      .select('*, place_answers(id, answered_by, answer, created_at)')
      .eq('circle_id', circle.id)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(40)
    setError(error ? errorText(error) : '')
    if (!error) setQuestions(data as Question[])
  }, [circle])

  useEffect(() => {
    void loadQuestions()
  }, [loadQuestions])

  const fits = useMemo(
    () => (here ? fitSpareMinutes(posts, here, spare, me) : []),
    [posts, here, spare, me],
  )
  const nearbyQuestions = useMemo(
    () =>
      here
        ? (questions ?? [])
            .map((q) => ({ q, d: distanceM(here, { lat: q.lat, lng: q.lng }) }))
            .sort((a, b) => a.d - b.d)
        : [],
    [questions, here],
  )

  return (
    <div className="page-wide pb-8">
      <PageHeader title={tr('Spare minutes')} subtitle={tr('Turn waiting time into help nearby')} />

      <div className="px-4 md:px-6">
        <Card className="p-4">
          <p className="flex items-center gap-2 text-sm font-medium text-ink-950">
            <Timer size={18} strokeWidth={1.75} className="text-accent-strong" /> {tr('I have…')}
          </p>
          <div className="mt-4 grid grid-cols-4 gap-2" role="radiogroup" aria-label={tr('Spare minutes')}>
            {SPARE_CHOICES.map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={spare === m}
                onClick={() => setSpare(m)}
                className={`h-12 rounded-xl text-sm font-semibold tabular-nums transition-colors ${
                  spare === m ? 'bg-accent text-on-accent' : 'hairline bg-surface/70 text-ink-900'
                }`}
              >
                {num(m)} {tr('min')}
              </button>
            ))}
          </div>
        </Card>
      </div>

      {error && (
        <div className="mt-4 px-4 md:px-6">
          <LoadFailed error={error} again={loadQuestions} />
        </div>
      )}

      <section className="mt-6 px-4 md:px-6">
        <h2 className="mb-2 px-1 text-sm font-semibold text-ink-950">
          {tr('Fits your')} {num(spare)} {tr('minutes')}{' '}
          <span className="font-normal text-ink-500">· {fits.length}</span>
        </h2>
        {fits.length === 0 ? (
          <Card className="p-4 text-sm leading-5 text-ink-500">
            {tr('Nothing fits')} {num(spare)} {tr('minutes right now. Try a longer time or answer a question below.')}
          </Card>
        ) : (
          <div className="space-y-2">
            {fits.slice(0, 8).map(({ post, distance }) => (
              <PostCard key={post.id} post={post} distance={distance} />
            ))}
          </div>
        )}
      </section>

      <section className="mt-6 px-4 md:px-6">
        <h2 className="mb-2 px-1 text-sm font-semibold text-ink-950">{tr('Quick questions nearby')}</h2>
        {questions === null ? !error && circle && <Spinner rows={2} /> : nearbyQuestions.length === 0 ? (
          <EmptyState title={tr('No questions right now')}>
            {tr('Ask one below, like “Is the library full?”')}
          </EmptyState>
        ) : (
          <div className="space-y-2">
            {nearbyQuestions.map(({ q, d }) => (
              <QuestionCard key={q.id} q={q} distance={d} me={me} onChange={loadQuestions} />
            ))}
          </div>
        )}
      </section>

      <NeedCommunity className="mt-6 px-4 md:px-6" />
      {circle && here && (
        <section className="mt-4 px-4 md:px-6">
          <AskQuestion circleId={circle.id} here={here} onAsked={loadQuestions} />
        </section>
      )}
    </div>
  )
}

function QuestionCard({
  q,
  distance,
  me,
  onChange,
}: {
  q: Question
  distance: number
  me: string
  onChange: () => void
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const mine = q.asked_by === me
  const answered = q.place_answers.some((a) => a.answered_by === me)
  const answers = [...q.place_answers].sort((a, b) => b.created_at.localeCompare(a.created_at))

  async function answer(value: string) {
    const v = value.trim()
    if (!v) return
    setBusy(true)
    setError('')
    const { error } = await supabase.from('place_answers').insert({ question_id: q.id, answer: v })
    setBusy(false)
    if (error) return setError(errorText(error))
    setText('')
    onChange()
  }

  async function remove() {
    await supabase.from('place_questions').delete().eq('id', q.id)
    onChange()
  }

  return (
    <Card className="p-4">
      <p className="flex items-center gap-2 text-xs text-ink-500">
        <MapPin size={13} strokeWidth={1.75} /> {q.place_label} · {formatDistance(distance)} ·{' '}
        {timeAgo(q.created_at)}
        {!mine && (
          <ReportButton
            kind="place_question"
            target={q.id}
            targetUser={q.asked_by}
            look="icon"
            className="-my-1 ml-auto"
          />
        )}
      </p>
      <p className="mt-1 flex gap-2 text-sm font-medium text-ink-950">
        <MessageCircleQuestion
          size={18}
          strokeWidth={1.6}
          className="mt-1 shrink-0 text-accent-strong"
        />
        {q.question}
      </p>

      {answers.length > 0 && (
        <ul className="mt-2 space-y-2">
          {answers.map((a) => (
            <li
              key={a.id}
              style={{ opacity: fade(a.created_at) }}
              className="rounded-xl bg-accent-tint px-4 py-2 text-sm text-ink-900"
            >
              {a.answer}
              <span className="ml-2 text-xs text-ink-500">{timeAgo(a.created_at)}</span>
            </li>
          ))}
        </ul>
      )}

      {mine ? (
        <button onClick={remove} className="mt-2 text-xs text-ink-500 hover:text-urgent">
          {tr('Close my question')}
        </button>
      ) : answered ? (
        <p className="mt-2 text-xs text-ink-500">{tr('You answered. Thank you.')}</p>
      ) : (
        <div className="mt-4">
          <div className="flex flex-wrap gap-2">
            {QUICK_ANSWERS.map((a) => (
              <button
                key={a}
                disabled={busy}
                onClick={() => answer(a)}
                className="hairline h-11 rounded-xl bg-surface/80 px-4 text-sm text-ink-900 hover:bg-surface"
              >
                {tr(a)}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void answer(text)
            }}
            className="mt-2 flex gap-2"
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={140}
              placeholder={tr('Or write a short answer')}
              aria-label={tr('Your answer')}
              className={`${inputClass} h-10!`}
            />
            <button
              type="submit"
              disabled={busy || !text.trim()}
              aria-label={tr('Send answer')}
              className="btn-primary h-11! w-11! shrink-0 px-0!"
            >
              <Send size={16} strokeWidth={1.75} />
            </button>
          </form>
        </div>
      )}
      {error && (
        <div className="mt-2">
          <Notice>{error}</Notice>
        </div>
      )}
    </Card>
  )
}

function AskQuestion({
  circleId,
  here,
  onAsked,
}: {
  circleId: string
  here: LatLng
  onAsked: () => void
}) {
  const [place, setPlace] = useState('')
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (place.trim().length < 2) return setError(tr('Which place? For example “AIUB library”.'))
    if (question.trim().length < 5) return setError(tr('Please write the question.'))
    setBusy(true)
    setError('')
    const { error } = await supabase.from('place_questions').insert({
      circle_id: circleId,
      place_label: place.trim(),
      lat: here.lat,
      lng: here.lng,
      question: question.trim(),
    })
    setBusy(false)
    if (error)
      return setError(
        error.message.includes('row-level security')
          ? tr('You already have 5 open questions. Close one first.')
          : errorText(error),
      )
    setQuestion('')
    onAsked()
  }

  return (
    <Card className="p-4">
      <h2 className="text-sm font-semibold text-ink-950">{tr('Ask about a place')}</h2>
      <p className="mt-1 text-xs text-ink-500">
        {tr('People nearby answer in a line. Closes by itself after 3 hours.')}
      </p>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <Field label={tr('Place')}>
          <input
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            maxLength={60}
            placeholder={tr('AIUB library')}
            className={inputClass}
          />
        </Field>
        <Field label={tr('Question')}>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={120}
            placeholder={tr('Is it crowded?')}
            className={inputClass}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          {TEMPLATES.map((t) => (
            <button
              type="button"
              key={t}
              onClick={() => setQuestion(tr(t))}
              className="hairline h-11 rounded-xl bg-surface/80 px-4 text-sm text-ink-700 hover:bg-surface"
            >
              {tr(t)}
            </button>
          ))}
        </div>
        {error && <Notice>{error}</Notice>}
        <Button type="submit" busy={busy} className="w-full">
          {tr('Ask nearby')}
        </Button>
      </form>
    </Card>
  )
}
