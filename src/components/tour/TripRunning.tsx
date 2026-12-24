// While a trip is recorded and the person is somewhere else in the app: a small sign that leads back to the tour's map.
import { Link, useLocation } from 'react-router'
import { useLiveTrip } from '../../lib/tripRecorder'
import { num, t as tr } from '../../lib/i18n'
import './trip.css'

export function TripRunning() {
  const live = useLiveTrip()
  const { pathname, search } = useLocation()
  if (!live?.rec.on) return null
  const to = `/events/${live.key.split(':')[1]}?tab=map`
  if (`${pathname}${search}` === to) return null
  return (
    <Link to={to} className="trip-running glass-strong">
      <span className="trip-dot is-on" aria-hidden />
      {tr('Recording')} · {tr('{v} km', { v: num((live.metres / 1000).toFixed(1)) })}
    </Link>
  )
}
