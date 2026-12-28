import { test } from 'node:test'
import assert from 'node:assert/strict'
import { factsOf, filterListings, type Listing } from '../src/lib/opportunities.ts'

const base: Listing = {
  id: '',
  kind: 'job',
  title: '',
  org: '',
  area: '',
  field: null,
  work_mode: null,
  paid: true,
  pay_label: '',
  rent: null,
  for_whom: null,
  details: '',
  apply_by: null,
  is_demo: true,
  featured: false,
  poster_id: null,
  active: true,
  created_at: '2026-12-03T00:00:00Z',
}
const L = (o: Partial<Listing>): Listing => ({ ...base, ...o })
const list = [
  L({ id: 'j1', kind: 'job', title: 'React developer', field: 'software', work_mode: 'hybrid', area: 'Banani' }),
  L({ id: 'j2', kind: 'job', title: 'Maths tutor', field: 'teaching', work_mode: 'onsite', area: 'Kuril' }),
  L({ id: 'i1', kind: 'internship', title: 'Accounts intern', field: 'finance', paid: false }),
  L({ id: 'i2', kind: 'internship', title: 'Flutter intern', field: 'software', work_mode: 'remote' }),
  L({ id: 't1', kind: 'to_let', title: 'Room for a female student', rent: 6500, for_whom: 'female' }),
  L({ id: 't2', kind: 'to_let', title: 'Family flat', rent: 22000, for_whom: 'family' }),
  L({ id: 't3', kind: 'to_let', title: 'Studio', rent: 9500, for_whom: 'anyone' }),
]
const ids = (r: Listing[]) => r.map((x) => x.id)

test('the tab picks the kind', () => {
  assert.deepEqual(ids(filterListings(list, { kind: 'job' })), ['j1', 'j2'])
  assert.deepEqual(ids(filterListings(list, { kind: 'to_let' })), ['t1', 't2', 't3'])
})

test('field, work mode and paid-only filters', () => {
  assert.deepEqual(ids(filterListings(list, { kind: 'internship', field: 'software' })), ['i2'])
  assert.deepEqual(ids(filterListings(list, { kind: 'job', workMode: 'onsite' })), ['j2'])
  assert.deepEqual(ids(filterListings(list, { kind: 'internship', paidOnly: true })), ['i2'])
})

test('rent limit and who a room is for ("anyone" rooms always match)', () => {
  assert.deepEqual(ids(filterListings(list, { kind: 'to_let', maxRent: 10000 })), ['t1', 't3'])
  assert.deepEqual(ids(filterListings(list, { kind: 'to_let', forWhom: 'female' })), ['t1', 't3'])
})

test('search looks in title, organisation and area, ignoring case', () => {
  assert.deepEqual(ids(filterListings(list, { kind: 'job', query: 'banani' })), ['j1'])
  assert.deepEqual(ids(filterListings(list, { kind: 'job', query: '  TUTOR ' })), ['j2'])
})

test('tuition: side, class, pay, place and subject', () => {
  const T = (o: Partial<Listing>) => L({ kind: 'tuition', side: 'wanted', level: 'ssc', subjects: ['Physics'], medium: 'bangla', days: 3, rent: 6000, work_mode: 'onsite', for_whom: 'anyone', ...o })
  const ads = [T({ id: 'a' }), T({ id: 'b', side: 'teach', level: 'hsc', rent: 3000, work_mode: 'hybrid', subjects: ['Maths'] }), T({ id: 'c', work_mode: 'remote', rent: 9000 }), L({ id: 'job' })]
  const ids = (f: object) => filterListings(ads, { kind: 'tuition', ...f }).map((l) => l.id).join('')
  assert.equal(ids({}), 'abc')
  assert.equal(ids({ side: 'teach' }), 'b')
  assert.equal(ids({ level: 'ssc' }), 'ac')
  assert.equal(ids({ minPay: 6000 }), 'ac')
  assert.equal(ids({ workMode: 'remote' }), 'bc') // "at home or online" is also online
  assert.equal(ids({ query: 'maths' }), 'b')
  assert.deepEqual(factsOf(ads[1]), ['I can teach', 'Class 11 to 12 (HSC)', 'Maths', 'Bangla medium', '3 days a week', 'At home or online'])
})
