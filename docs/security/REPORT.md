# Haatmilao security report

**Date:** 6 December 2026 · **Scope:** the app (React + Vite on Vercel), the Supabase database (tables, access rules,
storage) and the 7 Edge Functions. **Method:** free tools on our own computer (below) plus a manual review.

> Automated scans that find nothing don't prove the app is secure. This report says what was checked, what was
> found and what is still open.

## How to run

```
npm run security
```

`scripts/security-scan.mjs` runs every tool that is installed, writes raw results to `security-reports/` (not
committed) and prints a summary. For the OWASP ZAP part, first start the app on this computer in another terminal:
`npm run build; if ($?) { npm run preview }` in Windows PowerShell (http://localhost:4173). ZAP only ever scans
localhost. The preview sends the same security headers as the live site (`vite.config.ts` reads them from
`vercel.json`), so ZAP checks what production sends. ZAP needs Java; the script finds the free Temurin JRE itself.

| Tool | What it checks | Install (free) |
| --- | --- | --- |
| npm audit | known problems in npm packages | comes with Node |
| Gitleaks | keys and passwords in every commit and in the built app (`dist/`) | `winget install Gitleaks.Gitleaks` |
| Semgrep CE | code patterns (XSS, injection, unsafe redirects, secrets), rule packs p/typescript, p/react, p/javascript, p/owasp-top-ten, p/secrets; run with `--metrics=off`, code is never uploaded | `pip install semgrep` |
| Trivy | packages, settings files and secrets | `winget install AquaSecurity.Trivy` |
| OWASP ZAP | the running app on localhost (headers, cookies, common web problems) | `winget install ZAP.ZAP` |

Not used: Bandit and pip-audit (they check Python; the project has none). No paid or cloud scanner is used.

## Scan results (6 Dec)

| Tool | Result |
| --- | --- |
| npm audit, app packages (what browsers download) | 0 problems |
| npm audit, all packages | 4 moderate, all in build tools only (finding 5) |
| Gitleaks, git history (119 commits) | no leaks |
| Gitleaks, built app `dist/` | no leaks |
| Semgrep CE (179 files) | 0 findings |
| Trivy (packages, config, secrets) | 0 findings |
| OWASP ZAP (localhost, 7 Dec) | 1 Medium (CSP not set), 1 Low (X-Content-Type-Options missing), 1 Info. Both were the local preview only: the live site already sends them (checked with `curl -I`). Fixed: the preview now sends the live headers. Re-run 7 Dec after restarting the preview: both gone. Left: 1 Medium, `style-src 'unsafe-inline'` (finding 8, accepted), 1 Info |

### Again on 28 Dec

| Tool | Result |
| --- | --- |
| npm audit, app packages / all | 0 / 4 moderate, build tools only (finding 5) |
| Gitleaks, history | no leaks |
| Gitleaks, built app | 1 false alarm: the project's publishable key, which every browser gets; row rules protect the data |
| Semgrep CE | 1 accepted: `SandboxPlayer.tsx` sends a game its own page with `postMessage(..., '*')`. The frame is sandboxed without an origin, so no address can be named, and only the game itself is in the message |
| Trivy, OWASP ZAP (localhost) | nothing |

## Findings

Note (7 Dec): the first `npm run security` reported ZAP as "found something", but ZAP had not started (Java was
not on PATH). Fixed in `scripts/security-scan.mjs`; ZAP then ran a full spider and active scan of localhost.


| # | Finding | Severity | Where | Status |
| --- | --- | --- | --- | --- |
| 1 | Missing security headers | Medium | https://haatmilao.vercel.app (`vercel.json`) | Fixed and verified live, 6 Dec |
| 2 | Minigames could be played by a script | Medium (fairness, not data) | `games` Edge Function | Fixed (mostly), 6 Dec |
| 3 | Edge Functions allow calls from any website (CORS `*`) | Low | all 7 functions | Fixed and verified live, 6 Dec |
| 7 | Photo compression loaded its worker code from a public CDN at run time | Low | `src/pages/PostDetail.tsx` (browser-image-compression `useWebWorker`) | Fixed, 6 Dec |
| 4 | Games rate limit is per running copy of the function | Low | `supabase/functions/games/index.ts` | Accepted |
| 5 | 4 moderate advisories in build tools | Low | `glob`, `minimatch` via `vite-plugin-pwa` → `workbox-build` | Accepted, watch for updates |
| 6 | Sign-in brute force relies on Supabase's limits | Info | Supabase Auth | Owner to check the dashboard |
| 8 | CSP allows inline styles (`style-src 'unsafe-inline'`), found by ZAP | Medium (ZAP's rating) / Low in practice | `vercel.json` | Accepted for now |

### 1. Missing security headers (Medium)

- **Evidence:** `curl -I https://haatmilao.vercel.app` returns `Strict-Transport-Security` (from Vercel) but no
  `Content-Security-Policy`, `X-Frame-Options` / `frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`
  or `Permissions-Policy`.
- **Impact:** another site could show Haatmilao in a frame and trick taps (clickjacking); if a script injection
  bug ever appeared, nothing in the browser would limit it; full page addresses could leak to other sites.
- **Proposed fix:**
  1. Move the two small inline scripts in `index.html` (theme before first paint, old-browser check) into
     `public/boot-theme.js` and `public/boot-check.js`, loaded with `<script src>`, so the policy can say
     "only our own scripts".
  2. Add to `vercel.json` for every path:
     - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
       img-src 'self' data: blob: https://*.tile.openstreetmap.org https://hgvqfpjllyqdpzcursum.supabase.co;
       connect-src 'self' https://hgvqfpjllyqdpzcursum.supabase.co wss://hgvqfpjllyqdpzcursum.supabase.co
       https://nominatim.openstreetmap.org https://*.tile.openstreetmap.org; font-src 'self' data:;
       media-src 'self' blob:; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self';
       form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`
       (`'unsafe-inline'` for styles only: React sets style attributes; scripts stay strict)
     - `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
       `Permissions-Policy: camera=(self), microphone=(self), geolocation=(self), payment=()`
  3. Check every screen on the live site after the deploy (map tiles, photos, chat, voice, QR camera, install).
- **Applied (owner OK, 6 Dec):** exactly as proposed. Inline scripts moved to `public/boot-theme.js` and
  `public/boot-check.js`; the built `dist/index.html` has no inline script and the bundle has no `eval`.
- **Verification (done):** `curl -I https://haatmilao.vercel.app` shows all five headers; `scripts/shot.mjs`
  (which now prints browser errors) on Home, Nearby (map tiles), My way, Ask, Credits, Games, Profile and the
  welcome page: no browser errors; Safe or Not? played through the live screens (`scripts/play-ui.mjs`).
  Not checked by a script: camera (QR scan) and microphone (voice) need a real phone; the policy allows both
  through `Permissions-Policy` (self) and `media-src blob:`.

### 2. Minigames could be played by a script (Medium, fairness)

- **Evidence:** every puzzle was built in the browser, answer key included (`scripts/lib/game-answers.mjs` played
  perfectly).
- **Impact:** points, leaderboard place and a game streak. No private data. Game credits were already capped at
  one per 7 days.
- **Fix (owner chose options 1, 2, 4, 5 on 6 Dec):**
  - Safe or Not?: the app no longer contains the questions' answers (checked: the answer bank is not in `dist/`).
    Cards come from the server without answers; each answer is saved before it is revealed and can't change.
  - How Far?: each guess is saved before its distance is shown; the saved guesses are scored.
  - Handshake Beat: the server notes the start; a play sent back sooner than the song lasts, or with taps too even
    to be a person (spread under 5 ms over 10+ hits), is refused.
  - Main admins see a watch list: 5+ days in a row of full marks in every scored play (Admin panel → Games).
  - Game credit cap unchanged (one per 7 days).
- **Still possible (stated honestly):** How Far? shows both places on the map, so a script can still compute the
  distance; Relay Rush and Spare Minutes Dash are puzzles a program can solve (option 3, a time limit, was not
  chosen); the Safe or Not? question bank is in the public GitHub repository. The watch list is the backstop.
- **Verification:** `tests/game-anticheat.test.ts` (6 tests), `tests/sql/games_anticheat.test.sql`,
  `node scripts/e2e-games-anticheat.mjs` (16 checks on the live function), `node scripts/e2e-games.mjs`, and
  Safe or Not? played through the live screens (`scripts/play-ui.mjs`). All pass.

### 3. Edge Functions accept calls from any website (Low)

- **Evidence:** every function answers `Access-Control-Allow-Origin: *`.
- **Impact:** small. The functions need the person's sign-in token, which other websites can't read, and no
  cookies are used, so there is no cross-site request forgery. Limiting the origin is defence in depth.
- **Fix (owner OK, 6 Dec):** `supabase/functions/_shared/cors.ts` (`withCors`) wraps all 7 functions; only
  `https://haatmilao.vercel.app` and `http://localhost:5173` / `:4173` get their own address back, any other site
  gets the app's address, so its browser refuses the answer. Test: `tests/cors.test.ts` (3 tests).
- **Verification (done):** a preflight from `https://evil.example` to each of the 7 functions answers
  `Access-Control-Allow-Origin: https://haatmilao.vercel.app`; `e2e-flow`, `e2e-relay`, `e2e-admin`,
  `e2e-games` and a game played in the browser all pass.

### 7. Photo compression code from a public CDN (Low, fixed)

- **Evidence:** `browser-image-compression` with `useWebWorker: true` starts a worker that downloads the library
  from `cdn.jsdelivr.net` while the app runs (found while writing the Content-Security-Policy).
- **Impact:** code from outside our own site ran in a worker; a changed CDN file could have run in the app.
- **Fix:** `useWebWorker: false` (chat photos are small, compressing on the page is quick); the CSP also blocks it.

### 4. Games rate limit per function copy (Low, accepted)

The `games` function counts calls in memory (400 an hour per person per running copy). The AI functions count in
the database (writer 30/hour, assistant 20/hour, voice 30/hour), which holds across copies. A game call costs no
paid service, so the in-memory limit is enough for now.

### 5. Build-tool advisories (Low, accepted)

`glob` and `minimatch` advisories come through `vite-plugin-pwa` → `workbox-build`, which only run while building on
our computer or on Vercel; none of it is in the app people download (`npm audit --omit=dev`: 0). `npm audit fix
--force` would install a breaking older plugin, so we wait for an upstream update.

### 6. Sign-in brute force (Info)

Passwords are checked by Supabase Auth, which limits sign-in attempts per IP. Registration is closed during testing.
Owner to-do: Supabase dashboard → Authentication → Rate Limits, confirm the defaults are on.

### 8. Inline styles allowed by the CSP (Low, narrowed 28 Dec)

`<style>` elements are refused (`style-src-elem 'self'`); the glass styles moved into a file for it. Only `style="..."` on one
element stays allowed, because positions, colours of a theme and the map need it. All 61 pages were opened without an error.
Also new: `Cross-Origin-Opener-Policy: same-origin`. Google sign-in goes by redirect, not by a pop-up, so it is not touched.

### 9. Limits and foreign websites (done 28 Dec)

- The functions a browser calls refuse a foreign `Origin` (403) and anything that is not JSON (415) before they do any work.
- 17 tables got a limit an hour and a day in the database; 12 functions can no longer be called without an account.
- After a new password every other device is signed out.

## Checked and found fine

| Area | What we checked |
| --- | --- |
| SQL injection | The app never builds SQL text; it uses the Supabase client and Postgres functions with typed parameters. Every `security definer` function sets `search_path`. Semgrep: 0. |
| Cross-site scripting | No `dangerouslySetInnerHTML`, `innerHTML` or `eval`; React escapes text; AI replies have links stripped and are shown as text. |
| CSRF | Requests carry a bearer token, not cookies. |
| Access control / data isolation | Row level security on every table; tests `tests/sql/privacy`, `moderation`, `admin`, `games`, `games_anticheat`, `tours`, `quick_scan`, `streak_bonus` pass. Admins never see emails, chats, locations, CVs or credits. |
| Admin actions | `admin-ban` checks `is_app_admin()` with the caller's own token before using the server key; main admins can't be banned. |
| File uploads | Private buckets; chat photos 1 MB, JPEG/PNG/WebP, only into a request you are part of; CVs 2 MB, PDF only, only the applicant and the poster can open them, links last 2 minutes. |
| Path traversal | No server code reads files by a user-given path; storage paths are built from IDs and checked by policy. |
| SSRF | Functions only call fixed addresses (Gemini, Groq, Supabase); no user-supplied URL is ever fetched by the server. |
| Open redirect | After sign-in, only tour invite paths matching a strict pattern are followed (`src/lib/afterLogin.ts`). |
| Secrets | Gemini/Groq/service keys are Edge Function secrets only; the browser has only the public anon key (protected by RLS). Gitleaks: clean. |
| Sessions | Supabase JWTs with refresh; sign out clears them; banned accounts are blocked by Supabase Auth and database guards. |
| AI | `ai-assistant` has 5 safety layers (limits, crisis, personal data, harmful, prompt injection) and checks its own output; evaluation 24/24. There is no RAG / document retrieval in the app, so retrieval permissions don't apply. |
| Encryption | HTTPS everywhere with HSTS (preloaded); Supabase encrypts data at rest. |

## Not covered

- No manual penetration test of Supabase or Vercel themselves, and no load testing.
- The live database and live site were not attacked; ZAP is for localhost only.
- A lawyer has not checked the Privacy policy and Terms pages.
