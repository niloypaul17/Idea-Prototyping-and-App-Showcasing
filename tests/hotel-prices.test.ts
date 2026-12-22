import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cityFor, matchHotel } from '../src/lib/hotelPrices.ts'

const list = [
  { key: 'a', name: 'Pan Pacific Sonargaon Dhaka', lat: 23.74951, lng: 90.39448 },
  { key: 'b', name: 'Sky City Hotel Dhaka', lat: 23.743555, lng: 90.4128 },
  { key: 'c', name: 'Grand Palace Hotel & Resorts Dhaka', lat: 23.738714, lng: 90.41001 },
]

test('a hotel is matched only by name and place together', () => {
  assert.equal(matchHotel('Pan Pacific Sonargaon', { lat: 23.7497, lng: 90.3946 }, list)?.key, 'a')
  assert.equal(matchHotel('Hotel Sky City', { lat: 23.7436, lng: 90.4129 }, list)?.key, 'b')
  assert.equal(matchHotel('Pan Pacific Sonargaon', { lat: 23.87, lng: 90.39 }, list), null) // right name, wrong place
  assert.equal(matchHotel('Sky Garden Hotel', { lat: 23.743555, lng: 90.4128 }, list), null) // right place, other name
  assert.equal(matchHotel('Hotel', { lat: 23.743555, lng: 90.4128 }, list), null) // no distinctive word
})

test('only cities with a checked list get prices', () => {
  assert.equal(cityFor({ lat: 23.75, lng: 90.39 })?.key, 'g293936')
  assert.equal(cityFor({ lat: 22.63, lng: 92.2 }), undefined) // Rangamati
})
