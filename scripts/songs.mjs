// Makes the app's song list: supabase/migrations/20270109090100_songs_list.sql
// Source: Wikimedia Commons. Only songs that may be used under photos and videos, also cut to a part: CC0, public
// domain and CC BY. Never NC, ND or SA (SA would ask people to share their photo under the same licence).
// The songs stay on Wikimedia's servers; the list only holds name, artist, licence and links.
// Run: node scripts/songs.mjs <folder for the raw answers>   (one slow request at a time, and answers are kept, so a second run
// asks nothing. Wikimedia's robot rules forbid more: do not check the MP3 links with a script.)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUT = 'supabase/migrations/20270109090100_songs_list.sql'
const RAW = process.argv[2] ?? 'songs-raw'
mkdirSync(RAW, { recursive: true })

// [category, how many levels of sub-categories, artist ('' = from the file), words people may search with]
// Only artists who publish the licence themselves, and Musopen's own recordings of old composers. Left out on purpose:
// uploads nobody can trace back to the artist, old film songs copied from video sites, game soundtracks, LP transfers.
const ROOTS = [
  ['Audio files of Rabindra Sangeet', 0, '', 'rabindra sangeet tagore bangla bengali রবীন্দ্রসংগীত রবীন্দ্র বাংলা গান'],
  ['Audio files created by Jason Shaw (composer) from Audionautix', 2, 'Jason Shaw', ''],
  ['Audio files from Audionautix by genre', 2, 'Jason Shaw', ''],
  ['Audio files from Scott Buckley (website)', 1, 'Scott Buckley', 'cinematic calm'],
  ['Audio files of music by Scott Buckley', 1, 'Scott Buckley', 'cinematic calm'],
  ['Audio files created by John Bartmann from Free Music Archive', 1, 'John Bartmann', ''],
  ['Public Domain-Lofi Xmas Sludge by John Bartmann (album)', 0, 'John Bartmann', 'lofi christmas chill'],
  ['Audio files of music by Kevin MacLeod', 1, 'Kevin MacLeod', ''],
  ['Audio files of classical music by Kevin MacLeod', 1, 'Kevin MacLeod', 'classical'],
  ['Music by Brylie Christopher', 1, 'Brylie Christopher', ''],
  ['Musopen', 0, 'composer', 'classical'],
  ['Set Chopin Free', 0, 'composer', 'classical piano'],
]
const COMPOSERS = { Chopin: 'Frédéric Chopin', Beethoven: 'Ludwig van Beethoven', Mozart: 'Wolfgang Amadeus Mozart', Bach: 'Johann Sebastian Bach', Schubert: 'Franz Schubert', Mendelssohn: 'Felix Mendelssohn', Brahms: 'Johannes Brahms', Schumann: 'Robert Schumann', Dvořák: 'Antonín Dvořák', Tchaikovsky: 'Pyotr Tchaikovsky', Borodin: 'Alexander Borodin', Mussorgsky: 'Modest Mussorgsky', Grieg: 'Edvard Grieg', Haydn: 'Joseph Haydn', Smetana: 'Bedřich Smetana', Debussy: 'Claude Debussy', Vivaldi: 'Antonio Vivaldi' }
// A free recording is not enough: the tune itself must be free too. These are covers of tunes that are still protected
// (Christmas songs from 1934 to 1949, a computer game song), and names that do not fit an app for students.
const NOT_FREE = /santa claus is com|rudolph|drummer boy|let it snow|frosty|white christmas|winter wonderland|jingle bell rock|silver bells|pigstep|gypsy|on drugs|drunk|no ?melody|no cello/i
// file names without spaces: the real title, and what kind of music it is
const NAMES = {
  Bebop25: ['Bebop 25', 'jazz'], Boogiewoogiebed: ['Boogie Woogie Bed', 'piano upbeat'], Closertojazz: ['Closer To Jazz', 'jazz'], Datgroove: ['Dat Groove', 'funk upbeat'],
  Jumpinboogiewoogie: ['Jumpin Boogie Woogie', 'piano upbeat'], Lineoffire: ['Line of Fire', 'rock'], Mediumrock: ['Medium Rock', 'rock'], Oceanfloor: ['Ocean Floor', 'calm'],
  Panamahat: ['Panama Hat', 'latin upbeat'], Popmetal: ['Pop Metal', 'rock'], Radiorock: ['Radio Rock', 'rock'], Redwoodtrail: ['Redwood Trail', 'guitar'], Sidewayssamba: ['Sideways Samba', 'latin jazz upbeat'],
  Smoothjazznight: ['Smooth Jazz Night', 'jazz calm'], Smoothsailing: ['Smooth Sailing', 'calm'], Standardjazzbars: ['Standard Jazz Bars', 'jazz'], Yeahyeah: ['Yeah Yeah', 'upbeat'],
  '12Mornings': ['12 Mornings', 'calm'], SpazzmaticaPolka: ['Spazzmatica Polka', 'upbeat'], 'Mellow Cafe Vibe': ['Mellow Cafe Vibe', 'jazz calm'], 'A Kwela Fella': ['A Kwela Fella', 'upbeat'], 'Picnic On The Seine': ['Picnic On The Seine', 'upbeat'],
}
const PER_ARTIST = 90
const PER_COMPOSER = 14
const LICENCE = /^(CC0( 1\.0)?|CC BY \d\.\d( \w+)?|Public domain)$/i
const WORDS = ['jazz', 'classical', 'rock', 'electronic', 'ambient', 'folk', 'blues', 'piano', 'guitar', 'country', 'funk', 'reggae', 'disco', 'latin', 'march', 'waltz', 'christmas', 'lofi', 'calm', 'chill', 'dance', 'hip hop', 'comedy', 'dramatic', 'dark', 'orchestra', 'violin', 'flute', 'drum', 'synth', 'cinematic', 'bossa', 'swing', 'ragtime', 'techno', 'easy listening', 'acoustic', 'happy', 'sad', 'romantic', 'meditation']

const wait = (ms) => new Promise((d) => setTimeout(d, ms))
async function api(params) {
  const url = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ ...params, format: 'json', formatversion: '2' })
  for (let n = 0; n < 6; n++) {
    await wait(1200)
    const r = await fetch(url, { headers: { 'User-Agent': 'free-music-list/1.0 (one-off catalogue script)' } }).catch(() => null)
    if (r?.ok) return r.json()
    await wait(1000 * Math.max(10, Number(r?.headers.get('retry-after') ?? 0)))
  }
  throw new Error('Wikimedia did not answer: ' + url)
}
async function members(category) {
  const file = join(RAW, category.replace(/[^\w]+/g, '_') + '.json')
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  const files = [], subs = []
  for (let more = {}; more; ) {
    const d = await api({ action: 'query', generator: 'categorymembers', gcmtitle: 'Category:' + category, gcmtype: 'file', gcmlimit: '50', prop: 'videoinfo', viprop: 'url|size|mime|extmetadata|derivatives', ...more })
    files.push(...(d.query?.pages ?? []))
    more = d.continue
  }
  const s = await api({ action: 'query', list: 'categorymembers', cmtitle: 'Category:' + category, cmtype: 'subcat', cmlimit: '200' })
  subs.push(...(s.query?.categorymembers ?? []).map((c) => c.title.replace('Category:', '')))
  writeFileSync(file, JSON.stringify({ files, subs }))
  console.log(category, files.length, 'files,', subs.length, 'sub-categories')
  return { files, subs }
}

const plain = (h = '') => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim()
const songs = new Map() // by title and artist, so the same song is not in the list twice
const count = {}
const seen = new Set()

/** "File:Chopin - Waltz No. 15 (Olga Gurevich).flac" -> "Waltz No. 15" */
function titleOf(file, artist, composer) {
  let s = file.replace(/^File:/, '').replace(/\.\w{3,4}$/, '').replaceAll('_', ' ')
  s = s.replace(/\(?ISRC[ \w-]*\)?/i, '').replace(/\((MacLeod, Kevin|by .*?|Kevin MacLeod|Scott Buckley|Jason Shaw|Audionautix.*?|John Bartmann)\)/gi, '')
  for (const a of [artist, composer, 'Audionautix', 'Kevin MacLeod', 'Musopen', ...artist.split(' ').slice(-1)].filter(Boolean)) s = s.replace(new RegExp(`^\\s*(\\d+[ .-]+)?([\\p{L}.]+ )?${a}\\s*[-–:,]\\s*|\\s*[-–]\\s*(${a}|by ${a})\\s*$`, 'iu'), '')
  if (composer) s = s.replace(/^J\.? ?S\.? - /, '').replace(/\s*\([^)]*\)\s*$/, '')
  s = s.replace(/^Kevin ?(MacLeod)? - |KevinMacLeod$/, '').replace(/[,\s]+$/, '')
  s = s.replace(/^(audionautix[- ])?com-ccby-/i, '').replace(/[- ]?(full ?track|master|\(audio\))$/i, '').replace(/ \(Rabindra Sangeet\) on ([\w ]+?) by Paramanu Sarkar/, (_, on) => ` (${on.toLowerCase()})`)
  if (!s.includes(' ')) s = s.replaceAll('-', ' ')
  if (s === s.toUpperCase()) s = s.toLowerCase()
  // "op. 98 - iii. in e minor" -> "Op. 98 - III. in E minor"
  s = s.replace(/\b(op|no)\b(?=[. ]*\d)/gi, (w) => w[0].toUpperCase() + w[1].toLowerCase()).replace(/\b[ivx]+(?=\. )/g, (w) => w.toUpperCase()).replace(/\bin ([a-g])\b/g, (_, n) => 'in ' + n.toUpperCase())
  s = s.replace(/^\d{1,2}\s*[-–.]\s+/, '').replace(/\s+/g, ' ').trim()
  return s && s[0].toUpperCase() + s.slice(1)
}

async function walk(category, levels, who, words) {
  if (seen.has(category) || /videos? (with|of)|film|logo|portrait|photograph|sheet music|soundtrack$/i.test(category)) return
  seen.add(category)
  const { files, subs } = await members(category)
  for (const f of files) {
    const v = f.videoinfo?.[0]
    const m = v?.extmetadata
    if (!m || !/^(audio|application\/ogg)/.test(v.mime)) continue
    const licence = (m.LicenseShortName?.value ?? '').replace('Public Domain', 'Public domain')
    const mp3 = v.mime === 'audio/mpeg' ? v.url : v.derivatives?.find((d) => d.type?.startsWith('audio/mpeg'))?.src
    if (who === '' && !licence.startsWith('CC')) continue // old records of singers: the tune is free, the recording may not be
    if (!LICENCE.test(licence) || !mp3 || !(v.duration >= 25 && v.duration <= 420)) continue
    const said = plain(m.Artist?.value)
    let artist = who || said
    if (who === 'composer') {
      const last = Object.keys(COMPOSERS).find((c) => (f.title + ' ' + said).includes(c))
      // single parts of a studio recording, and old records somebody digitised
      if (!last || /European Archive/i.test(said + plain(m.Credit?.value)) || (v.mime.includes('wav') && !f.title.includes(last))) continue
      artist = COMPOSERS[last]
    } else if (who && said && !said.toLowerCase().includes(who.split(' ').at(-1).toLowerCase()) && who !== 'Brylie Christopher') continue // someone else's file in that category
    const file = titleOf(f.title, artist, who === 'composer' ? artist.split(' ').at(-1) : '')
    const [title, kind] = NAMES[file] ?? [file, '']
    const key = `${title}|${artist}`.toLowerCase()
    if (!title || NOT_FREE.test(title) || /IMSLP|^\d*$/.test(title) || title.length > 90 || !artist || artist.length > 60 || songs.has(key) || (count[artist] ?? 0) >= (who === 'composer' ? PER_COMPOSER : PER_ARTIST)) continue
    count[artist] = (count[artist] ?? 0) + 1
    const all = [words, kind, category, m.Categories?.value ?? '', title].join(' ').toLowerCase().replace(/[-_|]/g, ' ')
    const about = who === '' ? plain(m.ImageDescription?.value).split(/ is a /)[0].slice(0, 80).toLowerCase() : '' // the name in Latin letters
    songs.set(key, {
      page: 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(f.title.replaceAll(' ', '_')).replace('%3A', ':'),
      mp3: mp3.split('?')[0], title, artist, licence, licence_url: (m.LicenseUrl?.value ?? '').replace(/^http:/, 'https:'), seconds: Math.floor(v.duration),
      words: [...new Set([words, kind, about, ...WORDS.filter((w) => all.includes(w))].filter(Boolean).join(' ').split(/[\s()]+/).filter((w) => w.length > 2 || /[^\x00-\x7f]/.test(w)))].join(' '),
    })
  }
  if (levels) for (const s of subs) await walk(s, levels - 1, who, words + ' ' + (/by genre|from Audionautix$/.test(category) ? s.split(/ from | music/i)[0].toLowerCase() : ''))
}
for (const [c, levels, who, words] of ROOTS) await walk(c, levels, who, words)

const q = (s) => `'${String(s).replaceAll("'", "''")}'`
const rows = [...songs.values()].map((s, i) => `  (${i + 1}, ${[s.title, s.artist, s.licence, s.licence_url, s.page, s.mp3].map(q).join(', ')}, ${s.seconds}, ${q(s.words)})`)
writeFileSync(OUT, `-- Made by scripts/songs.mjs from Wikimedia Commons. Every song may be used under photos and videos and cut to a part
-- (CC0, public domain or CC BY); the app always shows the artist and the licence.
insert into public.songs (id, title, artist, licence, licence_url, page, mp3, seconds, words) values
${rows.join(',\n')};
`)
writeFileSync(join(RAW, '_songs.json'), JSON.stringify([...songs.values()], null, 1))
console.log(rows.length, 'songs kept', count)
