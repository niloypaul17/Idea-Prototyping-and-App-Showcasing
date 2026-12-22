// Ticket links for the Book tickets page. We sell nothing: each button opens the seller's own site. Checked in
// Chrome on 22 Dec 2026: Google Flights fills from, to and dates; bdtickets takes only the date; the railway site
// asks you to sign in first. No free source gives Bangladesh fares, so none are shown.
import { kmBetween } from './hotelPrices.ts'

export type City = { name: string; lat: number; lng: number; rail?: boolean; air?: string }
export const TICKET_CITIES: City[] = [
  { name: 'Dhaka', lat: 23.78, lng: 90.4, rail: true, air: 'DAC' },
  { name: 'Chattogram', lat: 22.35, lng: 91.82, rail: true, air: 'CGP' },
  { name: "Cox's Bazar", lat: 21.43, lng: 91.98, rail: true, air: 'CXB' },
  { name: 'Sylhet', lat: 24.9, lng: 91.87, rail: true, air: 'ZYL' },
  { name: 'Sreemangal', lat: 24.31, lng: 91.73, rail: true },
  { name: 'Rajshahi', lat: 24.37, lng: 88.6, rail: true, air: 'RJH' },
  { name: 'Khulna', lat: 22.82, lng: 89.55, rail: true },
  { name: 'Jashore', lat: 23.17, lng: 89.21, rail: true, air: 'JSR' },
  { name: 'Barishal', lat: 22.7, lng: 90.37, air: 'BZL' },
  { name: 'Saidpur', lat: 25.78, lng: 88.9, rail: true, air: 'SPD' },
  { name: 'Rangpur', lat: 25.74, lng: 89.25, rail: true },
  { name: 'Mymensingh', lat: 24.75, lng: 90.4, rail: true },
  { name: 'Cumilla', lat: 23.46, lng: 91.18, rail: true },
  { name: 'Dinajpur', lat: 25.63, lng: 88.64, rail: true },
]

/** the listed city a place (a tour's destination) is in or next to */
export const nearestCity = (at: { lat: number; lng: number }) =>
  TICKET_CITIES.map((c) => ({ c, km: kmBetween(at, c) })).sort((a, b) => a.km - b.km).find((x) => x.km <= 40)?.c

// "2027-01-05" to "05-Jan-2027", from the text itself so the day cannot shift with the time zone
const railDate = (day: string) => {
  const [y, m, d] = day.split('-')
  return `${d}-${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[Number(m) - 1]}-${y}`
}

export type TicketLink = { label: string; url: string }

/** `back` is the return date, '' for one way */
export function ticketLinks(from: City, to: City, go: string, back: string) {
  const legs = [{ from, to, day: go, way: 'Going' }, ...(back ? [{ from: to, to: from, day: back, way: 'Return' }] : [])]
  const name = (way: string, seller: string) => (back ? `${way}: ${seller}` : seller)
  const train: TicketLink[] =
    from.rail && to.rail
      ? legs.map((l) => ({
          label: name(l.way, 'Bangladesh Railway'),
          url: `https://eticket.railway.gov.bd/booking/train/search?${new URLSearchParams({ fromcity: l.from.name, tocity: l.to.name, doj: railDate(l.day), class: 'S_CHAIR' })}`,
        }))
      : []
  const bus: TicketLink[] = [
    ...legs.map((l) => ({
      label: name(l.way, 'bdtickets'),
      url: `https://bdtickets.com/bus/search?${new URLSearchParams({ from: l.from.name, to: l.to.name, journeyDate: l.day })}`,
    })),
    { label: 'Shohoz', url: 'https://www.shohoz.com/bus-tickets' },
  ]
  const trip = back
    ? `Round trip flights from ${from.name} to ${to.name} ${go} to ${back}` // with airport codes Google left the cities empty
    : `One way flights from ${from.air} to ${to.air} on ${go}`
  const flight: TicketLink[] =
    from.air && to.air ? [{ label: 'Google Flights', url: `https://www.google.com/travel/flights?${new URLSearchParams({ q: trip })}` }] : []
  return { train, bus, flight }
}
