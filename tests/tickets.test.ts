import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TICKET_CITIES, nearestCity, ticketLinks } from '../src/lib/tickets.ts'

const city = (n: string) => TICKET_CITIES.find((c) => c.name === n)!

test('one way has one link each way of travel, round trip adds the swapped return', () => {
  const one = ticketLinks(city('Dhaka'), city("Cox's Bazar"), '2027-01-05', '')
  assert.equal(one.train.length, 1)
  assert.match(one.train[0].url, /fromcity=Dhaka&tocity=Cox%27s\+Bazar&doj=05-Jan-2027/)
  assert.match(one.flight[0].url, /One\+way\+flights\+from\+DAC\+to\+CXB\+on\+2027-01-05/)

  assert.match(one.bus[0].url, /shohoz\.com\/bus-tickets\/booking\/bus\/search\?fromcity=Dhaka&tocity=Cox%27s\+Bazar&doj=05-Jan-2027&dor=$/)
  assert.match(one.flight[1].url, /trips=DAC%2CCXB%2C2027-01-05$/)

  const both = ticketLinks(city('Dhaka'), city('Sylhet'), '2027-01-05', '2027-01-08')
  assert.deepEqual(both.train.map((l) => l.label), ['Going: Bangladesh Railway', 'Return: Bangladesh Railway'])
  assert.match(both.train[1].url, /fromcity=Sylhet&tocity=Dhaka&doj=08-Jan-2027/)
  assert.match(both.bus[0].url, /doj=05-Jan-2027&dor=08-Jan-2027$/)
  assert.deepEqual(both.bus.map((l) => l.label), ['Shohoz', 'Going: bdtickets', 'Return: bdtickets'])
  assert.match(both.flight[1].url, /trips=DAC%2CZYL%2C2027-01-05%2CZYL%2CDAC%2C2027-01-08$/)
  assert.match(both.flight[0].url, /Round\+trip\+flights\+from\+Dhaka\+to\+Sylhet\+2027-01-05\+to\+2027-01-08/)
})

test('no train or flight is offered where there is none', () => {
  const links = ticketLinks(city('Dhaka'), city('Barishal'), '2027-01-05', '')
  assert.equal(links.train.length, 0)
  assert.equal(links.flight.length, 2)
  assert.equal(ticketLinks(city('Dhaka'), city('Khulna'), '2027-01-05', '').flight.length, 0)
})

test('a tour destination picks the city near it', () => {
  assert.equal(nearestCity({ lat: 21.44, lng: 92.0 })?.name, "Cox's Bazar")
  assert.equal(nearestCity({ lat: 23.38, lng: 92.29 }), undefined) // Sajek: no seller city nearby
})
