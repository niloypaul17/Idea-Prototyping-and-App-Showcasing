import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bookingLinks, overpassQuery, parseHotels, rankHotels } from '../src/lib/hotels.ts'

const osm = {
  elements: [
    { type: 'node', id: 1, lat: 23.82, lon: 90.42, tags: { tourism: 'hotel', name: 'Lake View', stars: '4', internet_access: 'wlan', website: 'lakeview.example.com', phone: '+880 1' } },
    { type: 'way', id: 2, center: { lat: 23.83, lon: 90.43 }, tags: { tourism: 'hostel', name: 'Backpack Nest' } },
    { type: 'node', id: 3, lat: 23.8, lon: 90.4, tags: { tourism: 'hotel' } }, // no name: skipped
    { type: 'node', id: 4, lat: 23.82, lon: 90.42, tags: { tourism: 'hotel', name: 'Lake View' } }, // same place: skipped
    { type: 'node', id: 5, lat: 23.9, lon: 90.5, tags: { tourism: 'hotel', name: 'Odd', website: 'javascript:alert(1)' } },
  ],
}

test('parses real fields, skips unnamed and duplicate places, keeps only safe web links', () => {
  const h = parseHotels(osm)
  assert.deepEqual(h.map((x) => x.name), ['Lake View', 'Backpack Nest', 'Odd'])
  assert.equal(h[0].stars, 4)
  assert.deepEqual(h[0].amenities, ['Wi-Fi'])
  assert.equal(h[0].website, 'https://lakeview.example.com')
  assert.equal(h[1].lat, 23.83) // a building: its centre
  assert.equal(h[2].website, undefined)
})

test('the Overpass question covers the box and the lodging kinds', () => {
  const q = overpassQuery({ south: 23.8, west: 90.4, north: 23.84, east: 90.44 })
  assert.match(q, /23\.8000,90\.4000,23\.8400,90\.4400/)
  assert.match(q, /hotel\|guest_house\|hostel/)
})

test('booking links open the hotel or its town with dates and guests filled in', () => {
  const [h] = parseHotels(osm)
  const links = bookingLinks(h, "Cox's Bazar", { checkin: '2026-12-20', checkout: '2026-12-23', guests: 3 })
  // this hotel is in Dhaka, so its own town wins over the area named on the screen
  assert.deepEqual(links.map((l) => l.site), ['Google Hotels', 'Booking.com', 'Agoda', 'Trip.com'])
  assert.match(links[0].url, /q=hotels\+near\+Lake\+View\+Dhaka&ts=/)
  assert.match(links[1].url, /ss=Dhaka&checkin=2026-12-20&checkout=2026-12-23&group_adults=3/)
  assert.match(links[2].url, /city=1390&checkIn=2026-12-20&checkOut=2026-12-23&rooms=1&adults=3/)
  assert.match(links[3].url, /cityId=733&.*checkin=2026-12-20&checkout=2026-12-23&crn=1&adult=3/)

  // the date code Google Hotels accepted in Chrome for 12 to 15 January 2027
  const jan = bookingLinks({ ...h, lat: 21.43, lng: 91.98 }, '', { checkin: '2027-01-12', checkout: '2027-01-15', guests: 2 })
  assert.match(jan[0].url, /ts=CAAaGhIYEhIKBwjrDxABGAwSBwjrDxABGA8yAggAKgcKBToDQkRU$/)

  // far from every town we know and no area: only the site that can still find the hotel
  assert.deepEqual(bookingLinks({ ...h, lat: 23.0, lng: 88.0 }, '', { checkin: '2027-01-12', checkout: '2027-01-15', guests: 2 }).map((l) => l.site), ['Google Hotels'])
})

test('picks: comfort ranks stars, saver ranks simple places', () => {
  const h = parseHotels(osm)
  const centre = { lat: 23.825, lng: 90.425 }
  assert.equal(rankHotels(h, centre, 'comfort')[0].name, 'Lake View')
  assert.equal(rankHotels(h, centre, 'saver')[0].name, 'Backpack Nest')
})

test('backup: Nominatim results become hotels, other place types are skipped', async () => {
  const { parseNominatim } = await import('../src/lib/hotels.ts')
  const h = parseNominatim([
    { osm_type: 'node', osm_id: 7, lat: '21.43', lon: '91.98', name: 'Sea Pearl', type: 'hotel', extratags: { stars: '3', website: 'seapearl.example.com' } },
    { osm_type: 'node', osm_id: 8, lat: '21.43', lon: '91.98', name: 'Hotel Road', type: 'road' },
  ])
  assert.equal(h.length, 1)
  assert.equal(h[0].name, 'Sea Pearl')
  assert.equal(h[0].stars, 3)
})
