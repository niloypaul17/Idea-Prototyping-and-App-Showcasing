// One command for all the free security scanners: `npm run security`.
// Everything runs on this computer; no code or data is uploaded (Semgrep runs with --metrics=off and only
// downloads public rule packs). Raw results go to security-reports/ (git-ignored); the written report
// with our review is docs/security/REPORT.md.
//
//   npm audit  - known problems in npm packages (app packages and build tools)
//   Gitleaks   - passwords/keys in any commit ever made, and in the built app (dist/) that browsers get
//   Semgrep CE - code patterns: XSS, injection, unsafe redirects, weak crypto, secrets
//   Trivy      - packages, settings files (vercel.json, Supabase config) and secrets
//   OWASP ZAP  - scans the app on THIS computer only (http://localhost:4173), and only if you started it
//                first with `npm run build && npm run preview` in another terminal. Never a live site.
//
// A missing tool is skipped with a note. Install: see docs/security/REPORT.md, "How to run".
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'

const OUT = 'security-reports'
mkdirSync(OUT, { recursive: true })
const home = process.env.LOCALAPPDATA ?? ''
const appdata = process.env.APPDATA ?? ''

// the first path that exists, else the bare name (found on PATH)
const find = (name, paths) => paths.find((p) => p && existsSync(p)) ?? name
const winget = (pkg, exe) => join(home, 'Microsoft/WinGet/Packages', `${pkg}_Microsoft.Winget.Source_8wekyb3d8bbwe`, exe)
const TOOLS = {
  gitleaks: find('gitleaks', [winget('Gitleaks.Gitleaks', 'gitleaks.exe')]),
  trivy: find('trivy', [winget('AquaSecurity.Trivy', 'trivy.exe')]),
  semgrep: find('semgrep', [join(appdata, 'Python/Python313/Scripts/semgrep.exe')]),
  zap: find('zap', ['C:/Program Files/ZAP/Zed Attack Proxy/zap.bat']),
}

// semgrep.exe starts a helper (pysemgrep) from its own folder, so that folder must be on PATH
const ENV = { ...process.env, SEMGREP_SEND_METRICS: 'off', PYTHONUTF8: '1' }
// ZAP needs Java; the free Eclipse Temurin JRE is installed but not always on PATH, so add its bin folder
const ADOPTIUM = 'C:/Program Files/Eclipse Adoptium'
const java = existsSync(ADOPTIUM) ? readdirSync(ADOPTIUM).map((d) => join(ADOPTIUM, d, 'bin')).find((b) => existsSync(b)) : undefined
ENV.Path = ENV.PATH = [dirname(TOOLS.semgrep), java, ENV.Path ?? ENV.PATH].filter(Boolean).join(delimiter)

const summary = []
// run a tool; `ok` decides from the exit code whether it found nothing (true) or something (false)
function run(label, cmd, args, ok = (code) => code === 0, cwd = undefined) {
  console.log(`\n=== ${label}`)
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32', env: ENV, cwd })
  if (r.error || r.status === null || r.status === 9009 || r.status === 127) {
    summary.push(`${label}: skipped (not installed)`)
    return
  }
  summary.push(`${label}: ${ok(r.status) ? 'nothing found' : `found something, see ${OUT}/`} (exit ${r.status})`)
}

const q = (p) => (p.includes(' ') ? `"${p}"` : p) // quote paths with spaces for the Windows shell

// 1. npm audit (exit 1 = at least one advisory)
run('npm audit (all packages)', 'npm', ['audit', '--json', `> ${OUT}/npm-audit.json`])
run('npm audit (app only, what browsers get)', 'npm', ['audit', '--omit=dev'])

// 2. Gitleaks: whole git history, then the built app if there is one
run('Gitleaks: git history', q(TOOLS.gitleaks), ['git', '.', '--redact', '--no-banner', '--report-format', 'json', '--report-path', `${OUT}/gitleaks-history.json`])
if (existsSync('dist'))
  run('Gitleaks: built app (dist/)', q(TOOLS.gitleaks), ['dir', 'dist', '--redact', '--no-banner', '--report-format', 'json', '--report-path', `${OUT}/gitleaks-dist.json`])

// 3. Semgrep CE with public rule packs (exit 1 with --error = findings)
run('Semgrep CE', q(TOOLS.semgrep), [
  'scan', '--metrics=off', '--error', '--quiet',
  '--config', 'p/typescript', '--config', 'p/react', '--config', 'p/javascript',
  '--config', 'p/owasp-top-ten', '--config', 'p/secrets',
  '--exclude', 'node_modules', '--exclude', 'dist', '--exclude', 'graphify-out', '--exclude', 'security-reports',
  '--json', '--output', `${OUT}/semgrep.json`,
  'src', 'supabase', 'scripts', 'index.html', 'vercel.json',
])

// 4. Trivy: packages, settings and secrets in the project folder (exit 1 = findings)
run('Trivy', q(TOOLS.trivy), [
  'fs', '--quiet', '--scanners', 'vuln,misconfig,secret', '--exit-code', '1',
  '--skip-dirs', 'node_modules', '--skip-dirs', 'dist', '--skip-dirs', 'graphify-out', '--skip-files', '.env.local',
  '--format', 'table', '--output', `${OUT}/trivy.txt`, '.',
])

// 5. OWASP ZAP, only against the app running on this computer
const LOCAL = 'http://localhost:4173'
let up = false
try {
  up = (await fetch(LOCAL, { signal: AbortSignal.timeout(2000) })).ok
} catch {
  up = false
}
if (up)
  // zap.bat starts zap-<version>.jar from its own folder, so it runs there; the report is security-reports/zap.html
  run('OWASP ZAP (localhost only)', q(TOOLS.zap), ['-cmd', '-quickurl', LOCAL, '-quickprogress', '-quickout', q(join(process.cwd(), OUT, 'zap.html'))], (code) => code === 0, dirname(TOOLS.zap))
else summary.push(`OWASP ZAP: skipped (start the app first: npm run build; if ($?) { npm run preview }  in another PowerShell window, then run this again)`)

writeFileSync(join(OUT, 'summary.txt'), summary.join('\n') + '\n')
console.log('\n=== Summary\n' + summary.join('\n'))
console.log(`\nAutomated scans can't prove the app is secure. Read docs/security/REPORT.md for the manual review.`)
