// How Far? screen: two Dhaka places pinned on the map (OpenStreetMap). Slide to your guess of the
// straight-line distance, then see the real one drawn as a line. Five rounds (rules: how-far.ts).
import { useState } from 'react'
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { Button } from '../components/ui'
import type { HowFarPuzzle } from '../../supabase/functions/_shared/games/how-far.ts'
import type { ScreenProps } from './types'
import { t } from '../lib/i18n'

export default function HowFar({ puzzle, onDone, color, busy, reveal }: ScreenProps<HowFarPuzzle, number[]>) {
  const [guesses, setGuesses] = useState<number[]>([])
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [guess, setGuess] = useState(5)
  const [shown, setShown] = useState(false)
  const i = shown ? guesses.length - 1 : guesses.length
  const round = puzzle.rounds[i]
  const last = guesses.length === puzzle.rounds.length
  const a: [number, number] = [round.a.lat, round.a.lng]
  const b: [number, number] = [round.b.lat, round.b.lng]
  const off = shown ? Math.round((Math.abs(guesses[i] - round.km) / round.km) * 100) : 0

  async function submit() {
    const g = Math.round(guess * 10) / 10
    // today's play: the guess is saved on the server first, so it can't change after the answer shows
    if (reveal) {
      setSaving(true)
      setSaveError(null)
      try {
        await reveal(guesses.length, g)
      } catch (e) {
        setSaveError(e instanceof Error ? e.message : 'Could not save your guess. Try again.')
        return
      } finally {
        setSaving(false)
      }
    }
    setGuesses((all) => [...all, g])
    setShown(true)
  }
  function next() {
    if (last) onDone(guesses)
    else {
      setShown(false)
      setGuess(5)
    }
  }

  return (
    <div>
      <p className="text-[13px] font-medium text-ink-500">
        {t('Round')} {i + 1} {t('of')} {puzzle.rounds.length}
      </p>
      <p className="mt-1 text-[17px] font-semibold leading-6 text-ink-950">
        {round.a.name} <span className="font-normal text-ink-500">{t('to')}</span> {round.b.name}
      </p>

      <div className="mt-3 overflow-hidden rounded-2xl">
        <MapContainer
          key={i}
          bounds={[a, b]}
          boundsOptions={{ padding: [48, 48] }}
          className="h-[34dvh] min-h-52 w-full"
          zoomControl={false}
          attributionControl
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          />
          {shown && <Polyline positions={[a, b]} pathOptions={{ color, weight: 4, dashArray: '8 8' }} />}
          {[round.a, round.b].map((p) => (
            <CircleMarker
              key={p.name}
              center={[p.lat, p.lng]}
              radius={9}
              pathOptions={{ color: '#fff', weight: 3, fillColor: color, fillOpacity: 1 }}
            >
              <Tooltip permanent direction="top" offset={[0, -10]}>
                {p.name}
              </Tooltip>
            </CircleMarker>
          ))}
        </MapContainer>
      </div>

      {!shown ? (
        <div className="mt-4">
          <label className="flex items-baseline justify-between" htmlFor="km">
            <span className="text-[15px] text-ink-700">{t('Your guess, straight line')}</span>
            <span className="text-[24px] font-medium tabular-nums text-ink-950">{guess.toFixed(1)} {t('km')}</span>
          </label>
          <input
            id="km"
            type="range"
            min={0.5}
            max={25}
            step={0.1}
            value={guess}
            onChange={(e) => setGuess(Number(e.target.value))}
            className="mt-2 h-10 w-full"
            style={{ accentColor: color }}
          />
          {saveError && <p className="mt-2 text-[15px] text-urgent" role="alert">{saveError}</p>}
          <Button className="mt-3 w-full" onClick={() => void submit()} busy={saving}>
            {t('Guess')}
          </Button>
        </div>
      ) : (
        <div className="mt-4">
          <div className="glass-lite rounded-[16px] p-3 text-[15px] leading-6 text-ink-900" role="status">
            {t('It is')} <span className="tabular-nums font-medium">{round.km.toFixed(1)} {t('km')}</span>{t('. You said')}{' '}
            <span className="tabular-nums font-medium">{guesses[i].toFixed(1)} {t('km')}</span>:{' '}
            {off <= 10 ? t('spot on.') : off <= 25 ? t('close, {off}% off.', { off }) : t('{off}% off.', { off })}
          </div>
          <Button className="mt-3 w-full" onClick={next} busy={busy}>
            {last ? t('See my score') : t('Next round')}
          </Button>
        </div>
      )}
    </div>
  )
}
