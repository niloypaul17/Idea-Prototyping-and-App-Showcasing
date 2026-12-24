// The Bangla list: values must keep the same {places}, really be Bangla, and cover the screens everybody sees first.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import bn from '../src/lib/bn.ts'
import { num, setLang, t } from '../src/lib/i18n.ts'
import { textsIn } from '../scripts/bn-missing.mjs'

const places = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()

test('every translation keeps its places and is written in Bangla', () => {
  for (const [en, b] of Object.entries(bn)) {
    assert.equal(places(b), places(en), en)
    // names and signs stay as they are; anything else with letters must be Bangla
    if (/[A-Za-z]/.test(b.replace(/\{\w+\}/g, '')) && !['EN', 'https://', '17XXXXXXXX', 'AIUB', 'AIUB26', 'OpenFreeMap', '· OpenMapTiles'].includes(en)) assert.match(b, /[\u0980-\u09ff]/, en)
    assert.doesNotMatch(b, /—|–/, en)
  }
})

test('no screen has English left', () => {
  const files = readdirSync('src', { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => /\.tsx?$/.test(f) && !/liquid-glass|bn\.ts/.test(f))
  for (const f of files) assert.deepEqual(textsIn('src/' + f).filter((k: string) => !bn[k]), [], f)
})

test('t and num follow the chosen language', async () => {
  ;(globalThis as { document?: unknown }).document = { documentElement: { lang: '' } }
  assert.equal(t('{n} comments', { n: 12 }), '12 comments')
  await setLang('bn', false)
  assert.equal(t('{n} comments', { n: 12 }), '১২টি মন্তব্য')
  assert.equal(num(2026), '২০২৬')
  assert.equal(t('not in the list'), 'not in the list')
  await setLang('en', false)
})

test('every situation and tip of "Safe or Not?" has Bangla', async () => {
  const { SAFETY_BANK } = await import('../supabase/functions/_shared/games/safe-or-not-bank.ts')
  assert.deepEqual(SAFETY_BANK.flatMap((c) => [c.text, c.tip]).filter((x) => !(x in bn)), [])
})
