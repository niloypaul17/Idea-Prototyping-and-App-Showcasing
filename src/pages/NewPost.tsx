import { NeedCommunity } from '../components/NeedCommunity'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ChevronRight, Mic, MicOff } from 'lucide-react'
import { ScanGlyph, AiGlyph } from '../components/NowGlyphs'
import { useSession } from '../hooks/useSession'
import { writeRequest } from '../lib/ai'
import { CATEGORIES, CATEGORY_KEYS } from '../lib/categories'
import { DEFAULT_CENTER, currentPosition, placeName } from '../lib/geo'
import { supabase, errorText } from '../lib/supabase'
import { keyFor, once } from '../lib/once'
import { MapView } from '../components/MapView'
import { Button, Card, Field, Notice, PageHeader, inputClass } from '../components/ui'
import { PlaceSearch, type Place } from '../components/PlaceSearch'
import type { AiCard, Category, LatLng } from '../types'
import { t as tr } from '../lib/i18n'
import { didSomething } from '../lib/push'

const EMPTY: AiCard = {
  type: 'ask',
  category: 'study',
  title: '',
  description: '',
  tags: [],
  urgency: 'normal',
  minutes: 15,
  credits: 1,
  place: '',
  relay_from: '',
  relay_to: '',
  safety: 'ok',
  safety_reason: '',
  study_hint: '',
  language: 'en',
}

// Minimal typing for the browser's free speech recognition (Chrome/Edge/Android).
type Recognition = {
  lang: string
  interimResults: boolean
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
  onend: () => void
  onerror: () => void
  start: () => void
  stop: () => void
}

// "Ask": write or speak a messy request, let the AI turn it into a card, check it, place it, post it.
export default function NewPost() {
  const { circle, refresh } = useSession()
  const navigate = useNavigate()
  // the AI assistant can open this page with a drafted request (after the user confirms it)
  const location = useLocation()
  const [text, setText] = useState(() => (location.state as { draft?: string } | null)?.draft ?? '')
  const [card, setCard] = useState<AiCard | null>(null)
  const [aiNote, setAiNote] = useState('')
  const [spot, setSpot] = useState<LatLng | null>(null)
  const [busy, setBusy] = useState<'ai' | 'post' | null>(null)
  const [error, setError] = useState('')
  const [listening, setListening] = useState(false)
  const [dest, setDest] = useState<Place | null>(null) // relay drop-off
  const [meet, setMeet] = useState<Place | null>(null) // public place to meet (safer than a home address)
  const [womenOnly, setWomenOnly] = useState(false) // only women helpers may accept
  // Quick scan sharing: null = follow the default (on for urgent / blood) until the person flips it
  const [shareNearby, setShareNearby] = useState<boolean | null>(null)
  const [lang, setLang] = useState<'bn-BD' | 'en-US'>('bn-BD')
  const recognition = useRef<Recognition | null>(null)

  const SpeechAPI =
    typeof window !== 'undefined'
      ? ((window as unknown as Record<string, unknown>).SpeechRecognition ??
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition)
      : undefined

  // Start from the user's position (they can tap the map to move the pin).
  useEffect(() => {
    currentPosition()
      .then(setSpot)
      .catch(() =>
        setSpot(
          circle?.center_lat != null
            ? { lat: circle.center_lat, lng: circle.center_lng! }
            : DEFAULT_CENTER,
        ),
      )
  }, [circle])

  function toggleMic() {
    if (!SpeechAPI) return
    if (listening) {
      recognition.current?.stop()
      return
    }
    const r = new (SpeechAPI as new () => Recognition)()
    r.lang = lang
    r.interimResults = false
    r.onresult = (e) => setText((t) => `${t} ${e.results[0][0].transcript}`.trim())
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    recognition.current = r
    setListening(true)
    r.start()
  }

  async function runAi() {
    setBusy('ai')
    setError('')
    try {
      const result = await writeRequest(text)
      setCard(result.card)
      setAiNote(
        result.provider === 'cache'
          ? 'Filled from a saved answer'
          : `Filled by ${result.provider === 'gemini' ? 'Gemini' : 'Groq'} in ${(result.latencyMs / 1000).toFixed(1)} s`,
      )
      if (!result.card.place && spot)
        placeName(spot).then((name) => name && setCard((c) => c && { ...c, place: name }))
    } catch (e) {
      setError(errorText(e))
      setCard({ ...EMPTY, description: text })
      setAiNote('')
    } finally {
      setBusy(null)
    }
  }

  async function post() {
    if (!card || !circle || !spot) return
    setBusy('post')
    setError('')
    const ask = {
      p_circle: circle.id,
      p_type: card.type,
      p_category: card.category,
      p_title: card.title,
      p_body: card.description,
      p_tags: card.tags,
      p_urgency: card.urgency,
      p_credits: card.credits,
      p_minutes: card.minutes,
      p_place_label: card.place,
      p_lat: spot.lat,
      p_lng: spot.lng,
      p_ai_drafted: Boolean(aiNote),
      p_study_hint: card.study_hint || null,
      p_women_only: womenOnly,
      p_meet_label: meet?.label ?? '',
      p_meet_lat: meet?.point.lat ?? null,
      p_meet_lng: meet?.point.lng ?? null,
    }
    const { data, error } = await once(keyFor(ask), (key) => supabase.rpc('create_post', ask).setHeader('x-client-key', key))
    if (!error && card.category === 'relay' && dest) {
      // a relay also needs its drop-off; the chain is planned on the request page
      const res = await supabase.rpc('set_relay_destination', {
        p_post: data,
        p_label: dest.label,
        p_lat: dest.point.lat,
        p_lng: dest.point.lng,
      })
      if (res.error) setError(errorText(res.error))
    }
    if (!error && openNearby) {
      // share with people nearby outside the circle (Quick scan). If this fails the request is
      // still posted, just circle-only, so it doesn't stop the person.
      await supabase.rpc('set_open_nearby', { p_post: data, p_on: true })
    }
    setBusy(null)
    if (error) return setError(errorText(error))
    void refresh()
    didSomething()
    navigate(`/post/${data}`, { replace: true, state: { share: 'new' } })
  }

  const set = <K extends keyof AiCard>(key: K, value: AiCard[K]) =>
    setCard((c) => c && { ...c, [key]: value })
  const blocked = card?.safety === 'block'
  // shared with people nearby? the person's choice, or by default urgent / blood asks
  const openNearby =
    shareNearby ?? (card?.urgency === 'high' || card?.category === 'urgent')

  return (
    <div className="page md:pt-4">
      <PageHeader
        title={tr('Ask for help')}
        subtitle={tr('In {v1} · asking is always free', { v1: circle?.name ?? 'your community' })}
      />

      <NeedCommunity className="px-4 pb-3 md:px-6" />
      <div className="rise-in pc-cols space-y-4 px-4 pb-8 md:px-6">
        {/* Quick scan moved here from the top bar (owner, 6 Dec): the other side of asking is helping */}
        <Link
          to="/scan"
          className="glass-lite flex items-center gap-3 rounded-[16px] p-3 md:hidden"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-caution-tint text-caution">
            <ScanGlyph size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-medium text-ink-950">{tr('Quick scan')}</span>
            <span className="block text-sm text-ink-500">{tr('Help someone nearby instead')}</span>
          </span>
          <ChevronRight size={18} strokeWidth={1.5} className="text-ink-300" />
        </Link>

        {/* Step 1: free text or voice */}
        <Card className="p-4">
          <label htmlFor="need" className="text-sm font-medium text-ink-700">
            {tr('What do you need? Bangla, English or Banglish')}
          </label>
          <textarea
            id="need"
            className="hairline mt-1.5 min-h-28 w-full resize-none rounded-[12px] bg-surface/80 p-3 text-base leading-6 placeholder:text-ink-500 focus:border-accent-strong focus:outline-none"
            placeholder={tr('charger ta hall e rekhe aschi, keu library te ante parbe?')}
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="mt-3 flex gap-2">
            {SpeechAPI ? (
              <div className="flex">
                <Button
                  kind="secondary"
                  type="button"
                  onClick={toggleMic}
                  className="rounded-r-none px-3"
                  aria-label={listening ? tr('Stop listening') : tr('Speak')}
                >
                  {listening ? (
                    <MicOff size={18} strokeWidth={1.5} />
                  ) : (
                    <Mic size={18} strokeWidth={1.5} />
                  )}
                </Button>
                <button
                  type="button"
                  className="tabular-nums hairline h-12 rounded-r-[10px] border-l-0 bg-surface/80 px-2 text-xs text-ink-700"
                  onClick={() => setLang(lang === 'bn-BD' ? 'en-US' : 'bn-BD')}
                  aria-label={tr('Speech language')}
                >
                  {lang === 'bn-BD' ? 'বাং' : tr('EN')}
                </button>
              </div>
            ) : null}
            <Button
              className="flex-1"
              onClick={runAi}
              busy={busy === 'ai'}
              disabled={text.trim().length < 3}
            >
              <AiGlyph size={18} />
              {tr('Write the request')}
            </Button>
          </div>
          {!card && (
            <button
              className="mt-3 text-sm text-ink-500 hover:text-ink-900"
              onClick={() => setCard({ ...EMPTY, description: text })}
            >
              {tr('Fill the form by hand')}
            </button>
          )}
        </Card>

        {error && <Notice tone="caution">{error}</Notice>}

        {/* Step 2: check and edit the card */}
        {card && (
          <Card className="pc-cols space-y-4 p-4">
            <div className="flex items-center justify-between">
              <p className="text-[15px] font-medium text-ink-950">{tr('Check your request')}</p>
              {aiNote && <span className="tabular-nums text-xs text-ink-500">{aiNote}</span>}
            </div>

            {card.safety !== 'ok' && (
              <Notice tone={blocked ? 'error' : 'caution'}>
                {blocked ? tr('This can’t be posted. ') : tr('Be careful: ')}
                {card.safety_reason || tr('Meet in a public place.')}
              </Notice>
            )}

            <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-ink-100 p-1">
              {(['ask', 'offer'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => set('type', t)}
                  className={`h-11 rounded-[6px] text-sm font-medium ${card.type === t ? 'bg-surface text-ink-950 shadow-sm' : 'text-ink-500'}`}
                >
                  {t === 'ask' ? tr('I need help') : tr('I can help')}
                </button>
              ))}
            </div>

            <Field label={tr('Category')}>
              <select
                className={inputClass}
                value={card.category}
                onChange={(e) => set('category', e.target.value as Category)}
              >
                {CATEGORY_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {tr(CATEGORIES[k].label)}
                  </option>
                ))}
              </select>
            </Field>
            {card.category === 'relay' && (
              <Field
                label={tr('Deliver to')}
                hint={tr('Where the item must go. People already heading that way carry it.')}
              >
                <PlaceSearch value={dest} onChange={setDest} />
              </Field>
            )}
            <Field label={tr('Title')}>
              <input
                className={inputClass}
                maxLength={80}
                value={card.title}
                onChange={(e) => set('title', e.target.value)}
                placeholder={tr(CATEGORIES[card.category].hint)}
              />
            </Field>
            <Field label={tr('Details')}>
              <textarea
                className="hairline min-h-20 w-full resize-none rounded-[12px] bg-surface/80 p-3 text-base leading-6 focus:border-accent-strong focus:outline-none"
                maxLength={600}
                value={card.description}
                onChange={(e) => set('description', e.target.value)}
              />
            </Field>
            <Field
              label={tr('Skills or topics')}
              hint={tr('Separate with commas. Helpers with these skills rank higher.')}
            >
              <input
                className={inputClass}
                value={card.tags.join(', ')}
                onChange={(e) =>
                  set(
                    'tags',
                    e.target.value
                      .split(',')
                      .map((t) => t.trim().toLowerCase())
                      .filter(Boolean)
                      .slice(0, 5),
                  )
                }
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label={tr('Minutes')}>
                <input
                  className={`${inputClass} tabular-nums`}
                  type="number"
                  min={5}
                  max={240}
                  step={5}
                  value={card.minutes}
                  onChange={(e) => {
                    const minutes = Math.max(5, Math.min(240, Number(e.target.value) || 5))
                    setCard(
                      (c) => c && { ...c, minutes, credits: Math.min(8, Math.ceil(minutes / 15)) },
                    )
                  }}
                />
              </Field>
              <Field label={tr('Shabash points for the helper')} hint={tr('Set by Haatmilao AI from the minutes')}>
                <p className="flex h-11 items-center tabular-nums text-[15px] text-ink-950">+{card.credits}</p>
              </Field>
            </div>

            <Field label={tr('Urgency')}>
              <div className="grid grid-cols-3 gap-1 rounded-[10px] bg-ink-100 p-1">
                {(['low', 'normal', 'high'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => set('urgency', u)}
                    className={`h-11 rounded-[6px] text-sm font-medium capitalize ${card.urgency === u ? 'bg-surface text-ink-950 shadow-sm' : 'text-ink-500'}`}
                  >
                    {u === 'high' ? tr('Urgent') : u}
                  </button>
                ))}
              </div>
            </Field>

            {/* Quick scan: let people nearby outside the circle see and take this request */}
            <button
              type="button"
              role="switch"
              aria-checked={openNearby}
              onClick={() => setShareNearby(!openNearby)}
              className="flex w-full items-center gap-3 rounded-[12px] bg-ink-100/60 p-3 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink-950">
                  {tr('Also show to people nearby outside my community')}
                </span>
                <span className="block text-xs leading-4 text-ink-500">
                  {tr('They find it with Quick scan. Your exact spot stays hidden; you choose if and when to share it.')}
                </span>
              </span>
              <span
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${openNearby ? 'bg-accent ring-1 ring-ink-950/60' : 'bg-ink-300/60'}`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${openNearby ? 'translate-x-5' : ''}`}
                />
              </span>
            </button>

            {card.study_hint && (
              <div className="rounded-[10px] bg-accent-tint p-3 text-sm leading-5 text-accent-strong">
                <span className="font-medium">{tr('Hint while you wait:')} </span>
                {card.study_hint}
              </div>
            )}

            <Field
              label={tr('Where')}
              hint={tr('Tap to move the pin. Others only ever see a ~200 m area, never your exact spot unless you share it.')}
            >
              <input
                className={inputClass}
                maxLength={80}
                value={card.place}
                onChange={(e) => set('place', e.target.value)}
                placeholder={tr('AIUB library, 2nd floor')}
              />
            </Field>
            {looksLikeAddress(card.place) && (
              <Notice tone="caution">
                {tr('That looks like a full address. Everyone in the community can read this line. Use a landmark instead (for example “near the AIUB gate”).')}
              </Notice>
            )}
            {spot && (
              <div className="overflow-hidden rounded-2xl">
                <MapView center={spot} zoom={17} pin={spot} onPick={setSpot} className="h-52" />
              </div>
            )}
            {card.category !== 'relay' && (
              <Field
                label={tr('Public meeting point (safer)')}
                hint={tr('A gate, library or shop. Your helper can meet you there without ever seeing your home.')}
              >
                <PlaceSearch value={meet} onChange={setMeet} />
              </Field>
            )}
            <SwitchRow
              on={womenOnly}
              onClick={() => setWomenOnly(!womenOnly)}
              title={tr('Women helpers only')}
              hint={tr('Only women can accept this request. It is a filter, so still meet in a public place.')}
            />

            <Button
              className="w-full"
              onClick={post}
              busy={busy === 'post'}
              disabled={
                blocked ||
                card.title.trim().length < 3 ||
                !spot ||
                (card.category === 'relay' && !dest)
              }
            >
              {tr('Post to')} {circle?.name ?? tr('community')}
            </Button>
          </Card>
        )}
      </div>
    </div>
  )
}

// A request line that reads like a street address (house, flat, road numbers) is easy to misuse.
const looksLikeAddress = (t: string) =>
  /\b(?:house|flat|apt|apartment|room|road|rd|lane|block|holding)\b[^\n]{0,12}\d/i.test(t) ||
  /\d+\s*(?:\/|,)?\s*[a-z]?\s*(?:road|rd|lane|street)\b/i.test(t)

function SwitchRow({
  on,
  onClick,
  title,
  hint,
}: {
  on: boolean
  onClick: () => void
  title: string
  hint: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-[12px] bg-ink-100/60 p-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink-950">{tr(title)}</span>
        <span className="block text-xs leading-4 text-ink-500">{tr(hint)}</span>
      </span>
      <span
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-accent ring-1 ring-ink-950/60' : 'bg-ink-300/60'}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`}
        />
      </span>
    </button>
  )
}
