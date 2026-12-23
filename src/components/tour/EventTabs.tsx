// The panels that only some events have: who is coming and the budget (party, other), food for the head
// count (party), tasks with a person and a due date (study), and links (study). All of them are notes for the
// group in tour_items / tour_members; only members can read or change them (the database checks).
import { useState, type FormEvent } from 'react'
import { ExternalLink, Minus, Plus } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { foodFor, headCount, inOrder, webLink } from '../../lib/events'
import { dayLabel, dhakaToday } from '../../lib/tours'
import { locale, moneyLocale, num, t } from '../../lib/i18n'
import '../../lib/plainGlass'
import { GlassCounter } from '../liquid-glass/glass-counter'
import { Avatar, Button, Card, inputClass } from '../ui'
import { TickBox, TickMark } from '../Motion'
import { ReorderList } from '../ReorderList'
import { AddForm, RemoveButton, WhoSelect, WhoTag, type PanelProps } from './parts'

const small = `${inputClass} h-11!`
const listCard = 'overflow-hidden [&_li+li]:border-t [&_li+li]:border-ink-100/80'
const Hint = ({ children }: { children: string }) => <p className="px-1 text-sm leading-5 text-ink-500">{children}</p>

const ANSWERS = [
  { id: 'going', label: 'I’m going' },
  { id: 'maybe', label: 'Maybe' },
  { id: 'no', label: 'Can’t come' },
] as const

export function GuestsTab({ tour, members, me, act }: PanelProps) {
  const mine = members.find((m) => m.user_id === me)
  const [food, setFood] = useState(mine?.food_choice ?? '')
  const [budget, setBudget] = useState(tour.budget == null ? '' : String(tour.budget))
  const n = headCount(members)
  const guests = mine?.extra_guests ?? 0
  const say = (rsvp: string | null | undefined, extra: number, eats = food) =>
    void act(() => supabase.rpc('rsvp_event', { p_tour: tour.id, p_rsvp: rsvp ?? 'going', p_guests: extra, p_food: eats }))
  const each = tour.budget ? Math.ceil(tour.budget / Math.max(1, n.going)) : 0

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4">
        <p className="text-base font-semibold text-ink-950">{t('Are you coming?')}</p>
        <div role="radiogroup" aria-label={t('Are you coming?')} className="grid grid-cols-3 gap-2">
          {ANSWERS.map((a) => {
            const on = mine?.rsvp === a.id
            return (
              <button key={a.id} type="button" role="radio" aria-checked={on} onClick={() => say(a.id, guests)} className={`flex min-h-12 items-center justify-center gap-1.5 rounded-[12px] px-2 text-sm font-medium ${on ? 'bg-accent text-on-accent' : 'hairline bg-surface/80 text-ink-900'}`}>
                <TickMark on={on} size={on ? 15 : 0} /> {t(a.label)}
              </button>
            )
          })}
        </div>
        {(mine?.rsvp === 'going' || mine?.rsvp === 'maybe') && (
          <>
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 text-base text-ink-900">{t('Guests I bring')}</span>
              <button type="button" className="btn-glass size-11 p-0" aria-label={t('One guest less')} disabled={guests === 0} onClick={() => say(mine.rsvp, guests - 1)}>
                <Minus size={18} aria-hidden />
              </button>
              <span className="w-8 text-center text-lg font-semibold tabular-nums">{num(guests)}</span>
              <button type="button" className="btn-glass size-11 p-0" aria-label={t('One guest more')} disabled={guests >= 20} onClick={() => say(mine.rsvp, guests + 1)}>
                <Plus size={18} aria-hidden />
              </button>
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                say(mine.rsvp, guests)
              }}
            >
              <input value={food} onChange={(e) => setFood(e.target.value)} maxLength={40} aria-label={t('What I eat or don’t eat')} placeholder={t('Food note: no beef, vegetarian…')} className={small} />
              <Button type="submit" kind="quiet" className="h-11! shrink-0 px-4! text-sm! whitespace-nowrap">{t('Save')}</Button>
            </form>
          </>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-2.5">
        <Card className="p-4">
          <p className="text-sm text-ink-500">{t('Coming, with guests')}</p>
          <p className="mt-1 text-[32px] font-semibold leading-none text-ink-950">
            <GlassCounter value={n.going} follow locales={locale()} />
          </p>
          {n.maybe > 0 && <p className="mt-1.5 text-sm text-ink-500">{t('+{n} maybe', { n: n.maybe })}</p>}
        </Card>
        <Card className="p-4">
          <p className="text-sm text-ink-500">{t('Budget per person')}</p>
          <p className="mt-1 text-[32px] font-semibold leading-none text-ink-950">
            {tour.budget ? <>৳<GlassCounter value={each} follow locales={moneyLocale()} /></> : '–'}
          </p>
          {tour.budget ? <p className="mt-1.5 text-sm text-ink-500">{t('৳{all} in all', { all: tour.budget.toLocaleString(moneyLocale()) })}</p> : null}
        </Card>
      </div>
      {tour.created_by === me && tour.status === 'planning' && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void act(() => supabase.from('tours').update({ budget: budget ? Number(budget) : null }).eq('id', tour.id))
          }}
        >
          <input value={budget} onChange={(e) => setBudget(e.target.value.replace(/\D/g, '').slice(0, 7))} inputMode="numeric" aria-label={t('Budget in taka')} placeholder={t('Budget in all, in taka')} className={small} />
          <Button type="submit" kind="quiet" className="h-11! shrink-0 px-4! text-sm! whitespace-nowrap">{t('Save')}</Button>
        </form>
      )}

      <Card className="divide-y divide-ink-100/80 overflow-hidden">
        {members.map((m) => (
          <div key={m.user_id} className="flex min-h-14 items-center gap-3 px-4 py-2">
            <Avatar name={m.profiles?.full_name ?? ''} photo={m.profiles?.avatar} size={34} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base text-ink-900">
                {m.user_id === me ? t('You') : m.profiles?.full_name}
                {(m.extra_guests ?? 0) > 0 && <span className="text-ink-500"> +{num(m.extra_guests!)}</span>}
              </span>
              {m.food_choice && <span className="block truncate text-sm text-ink-500">{m.food_choice}</span>}
            </span>
            <WhoTag name={m.rsvp === 'going' ? t('Coming') : m.rsvp === 'maybe' ? t('Maybe') : m.rsvp === 'no' ? t('Not coming') : t('No answer yet')} />
          </div>
        ))}
      </Card>
    </div>
  )
}

export function FoodTab({ tour, items, members, names, act, remove, reorder }: PanelProps) {
  const [text, setText] = useState('')
  const [qty, setQty] = useState('')
  const [unit, setUnit] = useState('')
  const [who, setWho] = useState('')
  const people = headCount(members).going
  const list = inOrder(items.filter((i) => i.kind === 'food'))

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    await act(() =>
      supabase.from('tour_items').insert({ tour_id: tour.id, kind: 'food', text: text.trim(), qty: Number(qty) > 0 ? Number(qty) : null, unit: unit.trim() || null, assigned_to: who || null }),
    )
    setText('')
    setQty('')
  }

  return (
    <div className="space-y-4">
      <Hint>{t('Write how much one person eats. The app works it out for the {n} people coming.', { n: people })}</Hint>
      {list.length > 0 && (
        <Card className={listCard}>
          <ReorderList items={list} onOrder={reorder} nameOf={(i) => i.text}>
            {(i) => (
              <div className="flex min-h-14 items-center gap-3 py-2 pl-4">
                <span className="min-w-0 flex-1">
                  <span className="block text-base text-ink-900">{i.text}</span>
                  {i.assigned_to && <span className="block text-sm text-ink-500">{t('{name} brings it', { name: names[i.assigned_to] ?? t('Someone') })}</span>}
                </span>
                {i.qty != null && (
                  <span className="shrink-0 text-right text-base font-semibold tabular-nums text-ink-950">
                    {num(foodFor(Number(i.qty), people))} {i.unit}
                  </span>
                )}
                <RemoveButton label={t('Remove {text}', { text: i.text })} onClick={() => remove(i)} />
              </div>
            )}
          </ReorderList>
        </Card>
      )}
      <AddForm onSubmit={add} label={t('Add food or drink')}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={140} placeholder={t('Biryani')} aria-label={t('Food or drink')} className={small} />
        <div className="flex gap-2">
          <input value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.]/g, '').slice(0, 7))} inputMode="decimal" placeholder={t('For one: 1')} aria-label={t('Amount for one person')} className={small} />
          <input value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={20} placeholder={t('plate, kg, litre')} aria-label={t('Counted in')} className={small} />
        </div>
        <WhoSelect value={who} onChange={setWho} members={members} names={names} label={t('Who brings it')} none={t('Nobody chosen yet')} />
      </AddForm>
    </div>
  )
}

export function TasksTab({ tour, items, members, names, act, remove, reorder }: PanelProps) {
  const [text, setText] = useState('')
  const [who, setWho] = useState('')
  const [day, setDay] = useState('')
  const today = dhakaToday()
  const all = inOrder(items.filter((i) => i.kind === 'task'), (a, b) => (a.day ?? '9').localeCompare(b.day ?? '9'))
  const open = all.filter((i) => !i.done)
  const done = all.filter((i) => i.done)

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    await act(() => supabase.from('tour_items').insert({ tour_id: tour.id, kind: 'task', text: text.trim(), assigned_to: who || null, day: day || null }))
    setText('')
    setDay('')
  }
  const line = (i: (typeof all)[number]) => (
    <div className="flex min-h-14 items-center gap-3 py-2 pl-4">
      <TickBox on={i.done} label={i.text} onToggle={() => void act(() => supabase.from('tour_items').update({ done: !i.done }).eq('id', i.id))} />
      <span className="min-w-0 flex-1">
        <span className={`block text-base ${i.done ? 'text-ink-500 line-through' : 'text-ink-900'}`}>{i.text}</span>
        {i.day && (
          <span className={`block text-sm ${!i.done && i.day < today ? 'font-medium text-urgent' : 'text-ink-500'}`}>
            {!i.done && i.day < today ? t('Late: was due {day}', { day: dayLabel(i.day) }) : t('Due {day}', { day: dayLabel(i.day) })}
          </span>
        )}
      </span>
      {i.assigned_to && <WhoTag name={names[i.assigned_to] ?? t('Someone')} />}
      <RemoveButton label={t('Remove {text}', { text: i.text })} onClick={() => remove(i)} />
    </div>
  )

  return (
    <div className="space-y-4">
      {all.length === 0 ? (
        <Hint>{t('Split the work: write a task, choose who does it and when it is due.')}</Hint>
      ) : (
        <p className="px-1 text-base font-medium text-ink-900">{t('{done} of {all} tasks done', { done: done.length, all: all.length })}</p>
      )}
      {open.length > 0 && (
        <Card className={listCard}>
          <ReorderList items={open} onOrder={reorder} nameOf={(i) => i.text}>{line}</ReorderList>
        </Card>
      )}
      {done.length > 0 && (
        <Card className={listCard}>
          <ul>{done.map((i) => <li key={i.id} data-row className="pr-3">{line(i)}</li>)}</ul>
        </Card>
      )}
      <AddForm onSubmit={add} label={t('Add a task')}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={140} placeholder={t('Write the introduction')} aria-label={t('Task')} className={small} />
        <WhoSelect value={who} onChange={setWho} members={members} names={names} label={t('Who does it')} none={t('Nobody chosen yet')} />
        <label className="flex items-center gap-3 px-1 text-sm whitespace-nowrap text-ink-700">
          {t('Due')}
          <input type="date" min={today} value={day} onChange={(e) => setDay(e.target.value)} className={small} />
        </label>
      </AddForm>
    </div>
  )
}

export function LinksTab({ tour, items, act, remove, reorder }: PanelProps) {
  const [text, setText] = useState('')
  const [url, setUrl] = useState('')
  const [bad, setBad] = useState(false)
  const list = inOrder(items.filter((i) => i.kind === 'link'))

  async function add(e: FormEvent) {
    e.preventDefault()
    const link = webLink(url)
    setBad(!link)
    if (!link) return
    await act(() => supabase.from('tour_items').insert({ tour_id: tour.id, kind: 'link', text: text.trim() || new URL(link).hostname, url: link }))
    setText('')
    setUrl('')
  }

  return (
    <div className="space-y-4">
      {list.length === 0 && <Hint>{t('Keep the group’s papers, videos and shared documents in one place.')}</Hint>}
      {list.length > 0 && (
        <Card className={listCard}>
          <ReorderList items={list} onOrder={reorder} nameOf={(i) => i.text}>
            {(i) => (
              <div className="flex min-h-14 items-center gap-2 py-2 pl-4">
                <a href={webLink(i.url ?? '') ?? undefined} target="_blank" rel="noopener noreferrer nofollow" className="flex min-h-11 min-w-0 flex-1 items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-medium text-accent-strong">{i.text}</span>
                    <span className="block truncate text-sm text-ink-500">{i.url?.replace(/^https?:\/\//, '')}</span>
                  </span>
                  <ExternalLink size={16} className="shrink-0 text-ink-500" aria-hidden />
                </a>
                <RemoveButton label={t('Remove {text}', { text: i.text })} onClick={() => remove(i)} />
              </div>
            )}
          </ReorderList>
        </Card>
      )}
      <AddForm onSubmit={add} label={t('Add a link')}>
        <input value={url} onChange={(e) => setUrl(e.target.value)} maxLength={500} inputMode="url" placeholder="https://" aria-label={t('Web address')} aria-invalid={bad} className={small} />
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={140} placeholder={t('Name, like “Lab guide”')} aria-label={t('Name of the link')} className={small} />
        {bad && <p className="px-1 text-sm text-urgent">{t('That is not a web address. Copy it from your browser.')}</p>}
      </AddForm>
    </div>
  )
}
