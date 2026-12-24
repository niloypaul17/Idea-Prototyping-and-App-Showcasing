// More songs for the app's list: Bangla and Hindi records of 1902 to 1905, raags, a flute and lofi.
// Makes supabase/migrations/20270110090100_more_songs.sql from Wikimedia Commons (names and links only, see lib/commons.mjs).
// Stricter than "it says CC BY": each song needs a licence somebody checked, or an age that makes it free for certain.
// Left out for that reason: film songs copied from video sites, Nazrul's songs (protected until 2036), Purrple Cat (some of
// their pages ask for the same licence on your photo), Free Music Archive files nobody has checked, "Honge Kaamyab" (protected words).
//   node scripts/songs-more.mjs <folder for the raw answers>
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { members, plain } from './lib/commons.mjs'

const RAW = process.argv[2] ?? 'songs-raw'
const FIRST_ID = 337 // after the list of songs.mjs
const OLD_BN = 'bangla bengali old gramophone record vintage বাংলা গান পুরনো রেকর্ড'
const OLD_HI = 'hindi hindustani old gramophone record vintage हिन्दी गाना पुराना হিন্দি গান পুরনো রেকর্ড'
const BAND = 'Classic Theatre Concert Company Band'

// [category, file, title, artist, search words]
const PICKED = [
  ['Gauhar Jaan', 'Jangala Kakhano Posh Meneng.ogg', 'Jangala Kakhano Posh Meneng (1904)', 'Gauhar Jaan', OLD_BN + ' গওহর জান'],
  ['Bengali music', 'Ali Baba - Chand Chakorey.ogg', 'Ali Baba: Chand Chakorey (1902)', BAND, OLD_BN + ' theatre'],
  ['Bengali music', 'Sri Krishna - Nipat Kapat Tuya Syam.ogg', 'Sri Krishna: Nipat Kapat Tuya Syam (1902)', BAND, OLD_BN + ' theatre'],
  ['Bengali music', 'Dole Lila - Bahiye Bahiye Jai.ogg', 'Dole Lila: Bahiye Bahiye Jai (1902)', BAND, OLD_BN + ' theatre'],
  ['Bengali music', 'Tune Khanabaj.ogg', 'Tune Khanabaj (1902)', BAND, OLD_BN + ' theatre'],
  ['Gauhar Jaan', 'Krishna Madho Ram Narayan.ogg', 'Krishna Madho Ram Narayan (1904)', 'Gauhar Jaan', OLD_HI + ' गौहर जान গওহর জান'],
  ['Gauhar Jaan', 'Aan Baan Jiya Mein Lago.ogg', 'Aan Baan Jiya Mein Lago (1904)', 'Gauhar Jaan', OLD_HI + ' urdu thumri गौहर जान গওহর জান'],
  ['Gauhar Jaan', 'Hai Gokul Ghar Ke Chora - Khyal Multani.ogg', 'Hai Gokul Ghar Ke Chora (1904)', 'Gauhar Jaan', OLD_HI + ' khyal गौहर जान গওহর জান'],
  ['Gauhar Jaan', 'Thumari By Gauhar Jaan Recorded in 1905.ogg', 'Thumri (1905)', 'Gauhar Jaan', OLD_HI + ' thumri गौहर जान গওহর জান'],
  ['Audio files of Hindustani music', 'Gokul Gaav Ke Choriwa (1904).ogg', 'Gokul Gaav Ke Choriwa (1904)', 'Fazal Hussain Khan', OLD_HI],
  ['Audio files of Hindustani music', 'Sohini Qawwali.ogg', 'Raag Sohini on sitar (1904)', 'Imdad Khan', OLD_HI + ' sitar raag classical'],
  ['Bansuri', 'Bansuri sample E bass.ogg', 'Bass bansuri', 'Unknown player (own recording)', 'bansuri flute banshi calm meditation raag বাঁশি बाँसुरी'],
  ['Lofi music', 'Study And Relax by Kevin MacLeod.ogg', 'Study And Relax', 'Kevin MacLeod', 'lofi lo-fi calm chill study jazz'],
  ['Lofi hip hop', 'Lofi music 001.wav', 'Lofi music 001', 'Luisalvaz', 'lofi lo-fi calm chill study beat'],
]
const all = new Map()
const find = async (category) => {
  if (!all.has(category)) all.set(category, (await members(category, RAW)).files)
  return all.get(category)
}
/** free for certain: age (records before 1923 by people who died long ago), the maker's own upload, or a checked licence */
const PROOF = /PD-old|PD India|Self-published work|Files from Gallica|reviewed licenses|from Incompetech/

function row(f, title, artist, words) {
  const v = f.videoinfo[0], m = v.extmetadata
  const licence = m.LicenseShortName.value.replace('Public Domain', 'Public domain')
  const mp3 = (v.mime === 'audio/mpeg' ? v.url : v.derivatives?.find((d) => d.type?.startsWith('audio/mpeg'))?.src)?.split('?')[0]
  assert.match(licence, /^(CC0|CC BY \d\.\d|Public domain)$/, title)
  assert.match(m.Categories.value, PROOF, `${title}: nobody checked its licence`)
  assert.ok(mp3 && v.duration >= 25, title)
  return { title, artist, licence, url: (m.LicenseUrl?.value ?? '').replace(/^http:/, 'https:'), page: 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(f.title.replaceAll(' ', '_')).replace('%3A', ':'), mp3, seconds: Math.floor(v.duration), words }
}
const songs = []
for (const [category, file, ...rest] of PICKED) {
  const f = (await find(category)).find((x) => x.title === 'File:' + file)
  assert.ok(f, `not in "${category}": ${file}`)
  songs.push(row(f, ...rest))
}
// "Rag Ras Barse", a radio programme of India's National Council of Educational Research and Training: old tunes, licence checked
for (const f of await find('Audio files of Hindustani music')) {
  const name = /^File:Rag (.+) - NCERT\./.exec(f.title)?.[1]
  if (!name || !f.videoinfo?.[0]?.derivatives?.some((d) => d.type?.startsWith('audio/mpeg'))) continue
  const hindi = /[\u0900-\u097F][\u0900-\u097F ]*/.exec(plain(f.videoinfo[0].extmetadata.Credit?.value))?.[0].trim() ?? ''
  songs.push(row(f, `Raag ${name}`, 'NCERT', `rag raga hindi hindustani indian classical calm ${hindi} রাগ শাস্ত্রীয় হিন্দি`))
}
assert.equal(new Set(songs.map((s) => s.page)).size, songs.length, 'no song twice')

const q = (s) => `'${String(s).replaceAll("'", "''")}'`
writeFileSync('supabase/migrations/20270110090100_more_songs.sql', `-- Made by scripts/songs-more.mjs from Wikimedia Commons: Bangla and Hindi records of 1902 to 1905, raags, a flute and lofi.
-- Each one has a checked licence (CC0, CC BY) or is free because of its age; the app always shows the artist and the licence.
insert into public.songs (id, title, artist, licence, licence_url, page, mp3, seconds, words) values
${songs.map((s, i) => `  (${FIRST_ID + i}, ${[s.title, s.artist, s.licence, s.url, s.page, s.mp3].map(q).join(', ')}, ${s.seconds}, ${q(s.words)})`).join(',\n')};
`)
console.log(songs.length, 'songs:', songs.map((s) => `${s.title} ${s.seconds}s ${s.licence}`).join(' | '))
