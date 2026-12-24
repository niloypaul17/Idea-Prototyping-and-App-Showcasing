// Route Twins on My way: people in your circle who make the same daily trip at the same time
// (start and end within 600 m, leaving within 20 minutes). Off until you switch it on.
// Matching runs in the database (my_route_twins, migration 20261204140000_route_twins.sql), so
// nobody's trip leaves the server: you see first names, place names and times, never coordinates.
// Full names appear once both agree. Women only: matched only with women and hidden from men.
import { useCallback, useEffect, useState } from 'react'
import { ShieldCheck, UsersRound } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import type { Trip } from '../types'
import { Avatar, Button, Card, Notice, Spinner } from './ui'
import { t as tr } from '../lib/i18n'

type Twin = {
  link_id: string | null
  trip_id: string
  twin_trip_id: string
  first_name: string
  full_name: string | null
  from_label: string
  to_label: string
  leaves_min: number
  mode: string
  start_m: number
  end_m: number
  minutes_apart: number
  link_status: 'asked' | 'accepted' | null
  i_asked: boolean | null
}

const MODE: Record<string, string> = {
  walk: 'walks',
  rickshaw: 'rickshaw',
  bike: 'bike',
  bus: 'bus',
  car: 'car',
}
// minutes of the day -> "17:30", the same clock as the rest of the app
const clockOf = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

export function RouteTwins({ trip, onTripChange }: { trip: Trip; onTripChange: () => void }) {
  const [twins, setTwins] = useState<Twin[] | null>(null)
  const [isWoman, setIsWoman] = useState<boolean | null>(null)
  const [confirmWoman, setConfirmWoman] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!trip.twins) return setTwins([])
    const { data, error } = await supabase.rpc('my_route_twins')
    if (error) setError(errorText(error))
    setTwins(((data as Twin[]) ?? []).filter((t) => t.trip_id === trip.id))
  }, [trip])

  useEffect(() => {
    void load()
    supabase
      .from('private_details')
      .select('gender')
      .maybeSingle()
      .then(({ data }) => setIsWoman(data?.gender === 'female'))
  }, [load])

  async function setFlags(flags: Partial<Pick<Trip, 'twins' | 'twins_women_only'>>) {
    setError('')
    const { error } = await supabase.from('trips').update(flags).eq('id', trip.id)
    if (error) return setError(errorText(error))
    onTripChange()
  }

  async function womenOnly(on: boolean) {
    if (on && !isWoman) return setConfirmWoman(true)
    await setFlags({ twins_women_only: on })
  }

  async function iAmAWoman() {
    const { error } = await supabase
      .from('private_details')
      .upsert({ gender: 'female', updated_at: new Date().toISOString() })
    if (error) return setError(errorText(error))
    setIsWoman(true)
    setConfirmWoman(false)
    await setFlags({ twins_women_only: true })
  }

  async function ask(t: Twin) {
    const { error } = await supabase.rpc('ask_route_twin', {
      p_my_trip: t.trip_id,
      p_their_trip: t.twin_trip_id,
    })
    if (error) setError(errorText(error))
    void load()
  }

  async function answer(t: Twin, accept: boolean) {
    const { error } = await supabase.rpc('answer_route_twin', {
      p_link: t.link_id,
      p_accept: accept,
    })
    if (error) setError(errorText(error))
    void load()
  }

  if (!trip.repeat_daily)
    return (
      <Card className="p-4 text-sm leading-5 text-ink-500">
        <span className="font-medium text-ink-900">{tr('Route Twins')}</span> {tr('find people who make this trip with you every day. Save your trip as “every day” to use it.')}
      </Card>
    )

  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-accent-tint text-accent-strong">
          <UsersRound size={18} strokeWidth={1.6} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium text-ink-950">{tr('Route Twins')}</p>
          <p className="text-xs leading-5 text-ink-500">
            {tr('People who make this trip at the same time, every day')}
          </p>
        </div>
        <Switch
          label={tr('Find Route Twins')}
          on={trip.twins}
          onChange={(on) => void setFlags({ twins: on })}
        />
      </div>

      {trip.twins && (
        <>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-[12px] bg-ink-100/60 px-3 py-2.5">
            <span className="text-sm text-ink-900">{tr('Women only')}</span>
            <Switch
              label={tr('Women only')}
              on={trip.twins_women_only}
              onChange={(on) => void womenOnly(on)}
            />
          </div>
          {confirmWoman && (
            <div className="mt-2 rounded-[12px] bg-accent-tint p-3 text-sm leading-5 text-ink-900">
              {tr('Women-only matches you only with women, and men never see your trip. Are you a woman? This stays private and is used only for this.')}
              <div className="mt-2 flex gap-2">
                <Button className="h-11! px-3! text-sm!" onClick={iAmAWoman}>
                  {tr('Yes, I’m a woman')}
                </Button>
                <Button
                  kind="quiet"
                  className="h-11! px-3! text-sm!"
                  onClick={() => setConfirmWoman(false)}
                >
                  {tr('Not now')}
                </Button>
              </div>
            </div>
          )}

          <div className="mt-3 space-y-2.5">
            {twins === null ? <Spinner rows={1} /> : twins.length === 0 ? (
              <p className="text-sm leading-5 text-ink-500">
                {tr('No twins yet. When someone in your community makes the same trip within 20 minutes of you, they show up here.')}
              </p>
            ) : (
              twins.map((t) => (
                <div key={t.twin_trip_id} className="hairline rounded-[14px] bg-surface/70 p-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={t.full_name ?? t.first_name} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium text-ink-950">
                        {t.full_name ?? t.first_name}
                        {t.link_status === 'accepted' && (
                          <span className="ml-2 rounded-md bg-accent-tint px-2 py-0.5 text-xs font-semibold text-accent-strong">
                            {tr('Route Twin')}
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-ink-500">
                        {t.from_label} → {t.to_label}
                      </p>
                      <p className="text-xs text-ink-500">
                        {clockOf(t.leaves_min)} · {MODE[t.mode] ?? t.mode} ·{' '}
                        {t.minutes_apart === 0 ? tr('same time') : tr('{minutes_apart} min apart', { minutes_apart: t.minutes_apart })} {tr('· starts')} {t.start_m} {tr('m from you')}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2.5">
                    {t.link_status === null && (
                      <Button
                        kind="secondary"
                        className="h-11! w-full text-sm!"
                        onClick={() => ask(t)}
                      >
                        {tr('Go together?')}
                      </Button>
                    )}
                    {t.link_status === 'asked' && t.i_asked && (
                      <p className="text-center text-xs text-ink-500">
                        {tr('Asked. Waiting for an answer.')}
                      </p>
                    )}
                    {t.link_status === 'asked' && !t.i_asked && (
                      <div className="grid grid-cols-2 gap-2">
                        <Button className="h-11! text-sm!" onClick={() => answer(t, true)}>
                          {tr('Yes, let’s go')}
                        </Button>
                        <Button
                          kind="quiet"
                          className="h-11! text-sm!"
                          onClick={() => answer(t, false)}
                        >
                          {tr('No, thanks')}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
          <p className="mt-3 flex gap-1.5 text-xs leading-5 text-ink-500">
            <ShieldCheck size={15} strokeWidth={1.6} className="mt-0.5 shrink-0" />
            {tr('Only first names, place names and times are shared until you both say yes. Meet at a busy public spot the first time.')}
          </p>
        </>
      )}
      {error && (
        <div className="mt-3">
          <Notice>{error}</Notice>
        </div>
      )}
    </Card>
  )
}

function Switch({
  on,
  onChange,
  label,
}: {
  on: boolean
  onChange: (on: boolean) => void
  label: string
}) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-11 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-accent ring-1 ring-ink-950/60' : 'bg-ink-300/60'}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`}
      />
    </button>
  )
}
