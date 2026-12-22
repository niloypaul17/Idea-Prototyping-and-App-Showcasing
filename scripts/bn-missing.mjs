// Lists every text in the app that has no Bangla yet (src/lib/bn.ts): the words in t('...') and in label lists.
// Run: node scripts/bn-missing.mjs [only these files...]
import fs from 'node:fs'
import { parse } from '@babel/parser'
import bn from '../src/lib/bn.ts'

const LISTED = new Set(['label', 'short', 'note', 'hint', 'subtitle', 'plural', 'description', 'desc', 'blurb', 'heading', 'tip', 'cta', 'title'])
const SAME = new Set(['', 'Haat', 'milao']) // the logo's name stays as it is

/** The texts one file shows. */
export function textsIn(file) {
  const src = fs.readFileSync(file, 'utf8')
  const keys = new Set()
  const translates = /i18n(\.ts)?'/.test(src)
  const name = src.match(/\bt as (\w+)\b[^}]*\} from '[^']*i18n'/)?.[1] ?? 't'
  const add = (a) => {
    if (a?.type === 'StringLiteral') keys.add(a.value)
    if (a?.type === 'ConditionalExpression') (add(a.consequent), add(a.alternate))
    if (a?.type === 'LogicalExpression') (add(a.left), add(a.right))
  }
  const walk = (n) => {
    if (translates && n.type === 'CallExpression' && n.callee.name === name) add(n.arguments[0])
    if (n.type === 'ObjectProperty' && n.value.type === 'StringLiteral' && LISTED.has(n.key.name) && /[A-Za-z]{2}/.test(n.value.value)) keys.add(n.value.value)
    for (const [k, v] of Object.entries(n)) {
      if (k === 'loc' || k.endsWith('Comments')) continue
      if (Array.isArray(v)) v.forEach((x) => x?.type && walk(x))
      else if (v?.type) walk(v)
    }
  }
  walk(parse(src, { sourceType: 'module', plugins: ['typescript', 'jsx'] }).program)
  return [...keys].filter((k) => !SAME.has(k))
}

if (process.argv[1]?.endsWith('bn-missing.mjs')) {
  const files = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync('src', { recursive: true }).map((f) => 'src/' + f.replaceAll('\\', '/')).filter((f) => /\.tsx?$/.test(f) && !/liquid-glass|bn\.ts/.test(f))
  const seen = new Set(Object.keys(bn))
  let count = 0
  for (const f of files) {
    const missing = textsIn(f).filter((k) => !seen.has(k) && seen.add(k))
    if (missing.length) console.log(`## ${f}\n${missing.map((k) => JSON.stringify(k)).join('\n')}`)
    count += missing.length
  }
  console.log(`${count} texts have no Bangla yet`)
}
