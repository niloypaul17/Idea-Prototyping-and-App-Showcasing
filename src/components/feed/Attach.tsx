// "Add to your post": a place, people to tag, a song, an event. Used by the post composer and the story editor.
import { useEffect, useState } from 'react'
import { CalendarDays, Gamepad2, Handshake, MapPin, CalendarHeart, Music, Tag, UserPlus, X } from 'lucide-react'
import { searchPlace } from '../../lib/geo'
import { myHandshakes, searchPeople, type Person } from '../../lib/people'
import { GAME_TITLES } from '../../lib/gameStreak'
import { errorText, supabase } from '../../lib/supabase'
import type { EventKind, Extras, Tagged } from '../../lib/extras'
import { Avatar, inputClass } from '../ui'
import { DateBoxes } from '../DateBoxes'
import { SongPicker } from './SongPicker'
import { t as tr } from '../../lib/i18n'

export type Attached = { extras: Extras; tagged: Tagged[] }
type Panel = '' | 'place' | 'tag' | 'song' | 'event'
const row = 'glass-lite flex min-h-11 w-full items-center gap-2 rounded-[12px] px-3 text-left text-[15px] text-ink-900'
const chip = 'inline-flex min-h-9 items-center gap-1.5 rounded-[10px] bg-accent-tint px-2.5 text-sm font-medium text-accent-strong'

/** `onPlace`: the story editor puts every place on the picture itself, so there can be several. `video`: it has a sound of its own. */
export function Attach({ value, onChange, onPlace, longest = 30, video = false }: { value: Attached; onChange: (v: Attached) => void; onPlace?: (name: string) => void; longest?: 15 | 30; video?: boolean }) {
  const [panel, setPanel] = useState<Panel>('')
  const { extras, tagged } = value
  const set = (patch: Extras) => onChange({ tagged, extras: { ...extras, ...patch } })
  const tools: [Panel, string, typeof MapPin][] = [['place', 'Place', MapPin], ['tag', 'Tag', UserPlus], ['song', 'Music', Music], ['event', 'Event', CalendarDays]]

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-4 gap-1.5">
        {tools.map(([id, label, Icon]) => (
          <button key={id} type="button" aria-expanded={panel === id} onClick={() => setPanel(panel === id ? '' : id)} className={`flex h-14 flex-col items-center justify-center gap-0.5 rounded-[12px] text-[13px] font-medium ${panel === id ? 'bg-accent-tint text-accent-strong' : 'glass-lite text-ink-900'}`}>
            <Icon size={16} aria-hidden /> {label}
          </button>
        ))}
      </div>
      {(extras.location || extras.event || extras.song || tagged.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {extras.location && <button type="button" className={chip} onClick={() => set({ location: undefined })} aria-label={tr('Remove place {location}', { location: extras.location })}><MapPin size={13} aria-hidden /> {extras.location} <X size={13} aria-hidden /></button>}
          {extras.song && <button type="button" className={chip} onClick={() => set({ song: undefined })} aria-label={tr('Remove the song')}><Music size={13} aria-hidden /> <span className="max-w-40 truncate">{extras.song.title}</span> <X size={13} aria-hidden /></button>}
          {extras.event && <button type="button" className={chip} onClick={() => set({ event: undefined })} aria-label={tr('Remove event {title}', { title: extras.event.title })}><CalendarDays size={13} aria-hidden /> {extras.event.title} <X size={13} aria-hidden /></button>}
          {tagged.map((t) => <button key={t.id} type="button" className={chip} onClick={() => onChange({ extras, tagged: tagged.filter((x) => x.id !== t.id) })} aria-label={tr('Remove tag {name}', { name: t.name })}><Tag size={13} aria-hidden /> {t.name} <X size={13} aria-hidden /></button>)}
        </div>
      )}
      {panel === 'place' && <PlacePanel onPick={(location) => (onPlace ? onPlace(location) : set({ location }), setPanel(''))} />}
      {panel === 'song' && <SongPicker value={extras.song} longest={longest} video={video} onPick={(song) => (set({ song }), setPanel(''))} />}
      {panel === 'tag' && <TagPanel taken={tagged.map((t) => t.id)} onPick={(t) => onChange({ extras, tagged: [...tagged, t].slice(0, 10) })} />}
      {panel === 'event' && <EventPanel onPick={(event) => (set({ event }), setPanel(''))} />}
    </div>
  )
}

export function PlacePanel({ onPick }: { onPick: (name: string) => void }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  async function search() {
    if (!q.trim()) return
    setBusy(true)
    // the name only; no coordinates are saved
    const rows = await searchPlace(q).catch(() => [])
    setFound(rows.map((r) => r.label.split(',').slice(0, 2).join(',').trim()))
    setBusy(false)
  }
  return (
    <div className="space-y-1.5">
      <div className="flex gap-2">
        <input className={inputClass} value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void search())} placeholder={tr('Where are you?')} aria-label={tr('Place')} />
        <button type="button" onClick={() => void search()} disabled={busy} className="btn-glass h-12 shrink-0 px-3 text-sm">{busy ? tr('Searching…') : tr('Search')}</button>
      </div>
      {q.trim() && <button type="button" className={row} onClick={() => onPick(q.trim())}>{tr('Use "')}{q.trim()}&quot;</button>}
      {found?.map((f) => <button key={f} type="button" className={row} onClick={() => onPick(f)}><MapPin size={16} aria-hidden /> {f}</button>)}
      <p className="text-xs text-ink-500">{tr('Search by OpenStreetMap Nominatim')}</p>
    </div>
  )
}

function TagPanel({ taken, onPick }: { taken: string[]; onPick: (t: Tagged) => void }) {
  const [q, setQ] = useState('')
  const [people, setPeople] = useState<Person[]>([])
  const [friends, setFriends] = useState<Tagged[]>([])
  useEffect(() => void myHandshakes().then((l) => setFriends(l.map((p) => ({ id: p.id, name: p.full_name, avatar: p.avatar, shook: true }))), () => undefined), [])
  const near = friends.filter((f) => !taken.includes(f.id) && f.name.toLowerCase().includes(q.trim().toLowerCase()))
  const [error, setError] = useState('')
  useEffect(() => {
    if (q.trim().length < 2) return
    const t = setTimeout(() => void searchPeople(q).then(setPeople, (e) => setError(errorText(e))), 350)
    return () => clearTimeout(t)
  }, [q])
  const list = q.trim().length < 2 ? [] : people.filter((p) => !taken.includes(p.id) && !friends.some((f) => f.id === p.id) && (p.same_community || p.relation === 'following' || p.relation === 'handshake')).slice(0, 6)
  return (
    <div className="space-y-1.5">
      {near.length > 0 && (
        <>
          <p className="flex items-center gap-1.5 text-xs font-medium text-ink-700"><Handshake size={14} aria-hidden /> {tr('Your handshakes')}</p>
          <ul className="flex gap-1 overflow-x-auto pb-1">
            {near.map((f) => (
              <li key={f.id} className="shrink-0">
                <button type="button" aria-label={tr('Tag {name}', { name: f.name })} onClick={() => onPick(f)} className="flex w-[72px] flex-col items-center gap-1 rounded-[10px] py-1.5 text-xs text-ink-900">
                  <Avatar name={f.name} photo={f.avatar} size={48} />
                  <span className="w-full truncate text-center">{f.name.split(' ')[0]}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <input className={inputClass} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Type a name')} aria-label={tr('Tag someone')} />
      {list.map((p) => <button key={p.id} type="button" className={row} onClick={() => onPick({ id: p.id, name: p.full_name, avatar: p.avatar, shook: p.relation === 'handshake' })}><Avatar name={p.full_name} photo={p.avatar} size={28} /> {p.full_name}</button>)}
      {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
      <p className="text-xs text-ink-700">{tr('You can tag people from your communities, and people you follow or shook hands with.')}</p>
    </div>
  )
}

function EventPanel({ onPick }: { onPick: (e: NonNullable<Extras['event']>) => void }) {
  const [kind, setKind] = useState<EventKind>('date')
  const [tours, setTours] = useState<{ id: string; title: string }[]>([])
  const [games, setGames] = useState<{ id: string; title: string }[]>([])
  const [title, setTitle] = useState('')
  const [at, setAt] = useState('')
  const [place, setPlace] = useState('')
  useEffect(() => {
    // the database only shows me tours I am in and games that are approved
    void supabase.from('tours').select('id, title').neq('event_type', 'direct').eq('status', 'planning').order('start_date').limit(20).then(({ data }) => setTours(data ?? []))
    void supabase.from('hub_games').select('id, title').eq('status', 'approved').order('approved_at', { ascending: false }).limit(20).then(({ data }) => setGames([...(data ?? []), ...Object.entries(GAME_TITLES).map(([id, t]) => ({ id, title: t }))]))
  }, [])
  const kinds: [EventKind, string, typeof MapPin][] = [['date', 'Date', CalendarDays], ['tour', 'Event', CalendarHeart], ['game', 'Game', Gamepad2]]
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={tr('Kind of event')}>
        {kinds.map(([k, label, Icon]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={`flex h-11 items-center justify-center gap-1.5 rounded-[10px] text-sm ${kind === k ? 'bg-accent-tint font-medium text-accent-strong' : 'text-ink-700'}`}>
            <Icon size={15} aria-hidden /> {label}
          </button>
        ))}
      </div>
      {kind === 'date' ? (
        <>
          <input className={inputClass} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={tr('Name of the event')} aria-label={tr('Event name')} />
          <DateBoxes label={tr('Event date')} time value={at} onChange={setAt} />
          <input className={inputClass} value={place} maxLength={80} onChange={(e) => setPlace(e.target.value)} placeholder={tr('Where (optional)')} aria-label={tr('Event place')} />
          <button type="button" className="btn-glass h-11 w-full text-sm" disabled={title.trim().length < 3 || !at} onClick={() => onPick({ kind, title: title.trim(), at: at.slice(0, 16), place: place.trim() || undefined })}>{tr('Add this event')}</button>
        </>
      ) : (
        <div className="max-h-52 space-y-1.5 overflow-y-auto">
          {(kind === 'tour' ? tours : games).map((x) => <button key={x.id} type="button" className={row} onClick={() => onPick({ kind, ref: x.id, title: x.title })}>{x.title}</button>)}
          {kind === 'tour' && tours.length === 0 && <p className="text-sm text-ink-700">{tr('You have no event coming up. Make one under Events first.')}</p>}
        </div>
      )}
    </div>
  )
}
