// Ticket links for the Book tickets page. We sell nothing: each button opens the seller's own site with the cities and
// dates in the link. Shohoz, Google Flights and GoZayaan fill them in (seen in Chrome, 22 Dec 2026). bdtickets takes only
// the date and the railway site wants a sign-in first, so there people may have to choose the trip themselves (owner:
// fine). Do not test the railway site, or any site that blocks or checks visitors, with a script: it could ban us.
// No free source gives Bangladesh fares, so none are shown.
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

// "2027-01-05" to "05-Jan-2027" (railway and Shohoz), from the text itself so the day cannot shift with the time zone
const sellerDate = (day: string) => {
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
          url: `https://eticket.railway.gov.bd/booking/train/search?${new URLSearchParams({ fromcity: l.from.name, tocity: l.to.name, doj: sellerDate(l.day), class: 'S_CHAIR' })}`,
        }))
      : []
  const bus: TicketLink[] = [
    {
      label: 'Shohoz',
      url: `https://www.shohoz.com/bus-tickets/booking/bus/search?${new URLSearchParams({ fromcity: from.name, tocity: to.name, doj: sellerDate(go), dor: back && sellerDate(back) })}`,
    },
    ...legs.map((l) => ({
      label: name(l.way, 'bdtickets'),
      url: `https://bdtickets.com/bus/search?${new URLSearchParams({ from: l.from.name, to: l.to.name, journeyDate: l.day })}`,
    })),
  ]
  const trip = back
    ? `Round trip flights from ${from.name} to ${to.name} ${go} to ${back}` // with airport codes Google left the cities empty
    : `One way flights from ${from.air} to ${to.air} on ${go}`
  const flight: TicketLink[] =
    from.air && to.air
      ? [
          { label: 'Google Flights', url: `https://www.google.com/travel/flights?${new URLSearchParams({ q: trip })}` },
          {
            label: 'GoZayaan',
            url: `https://gozayaan.com/flight/list?${new URLSearchParams({ adult: '1', child: '0', child_age: '', infant: '0', cabin_class: 'Economy', trips: [from.air, to.air, go, ...(back ? [to.air, from.air, back] : [])].join() })}`,
          },
        ]
      : []
  return { train, bus, flight }
}
