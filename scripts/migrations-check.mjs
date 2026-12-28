// Before every push of the database: the migrations here and on the live project must be the same list, and a new one must come
// after everything that is live (Supabase leaves out one that is older). Reads only. Run: npm run migrations
import { execSync } from 'node:child_process'

const out = execSync('npx supabase migration list --linked', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
const list = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)).migrations
const live = list.filter((m) => m.remote).map((m) => m.remote), last = live.sort().at(-1)
const strange = list.filter((m) => !m.local).map((m) => m.remote), fresh = list.filter((m) => !m.remote).map((m) => m.local)
const late = fresh.filter((m) => m < last)
if (!list.length) { console.error('No list came back.'); process.exit(1) }
if (strange.length) console.error('Live, but not in this folder (git pull first):', strange.join(', '))
if (late.length) console.error(`Older than the last live one (${last}), give it a later number:`, late.join(', '))
console.log(`${live.length} live, ${fresh.length} new: ${fresh.join(', ') || 'none'}`)
process.exit(strange.length || late.length ? 1 : 0)
