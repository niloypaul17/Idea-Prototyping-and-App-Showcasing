# Status: where everything is

Updated after every big change, so anyone (or any new session) can see the current state at a glance.
**Last updated: Sun 6 Dec 2026 (phone layout pass: ideas 1-7 + Instagram/Facebook-style bottom bar; Privacy and Terms pages; no pills/purple; games anti-cheat; free security scanners + report; 3 new logo concepts to pick from).** Deadline: **11:59 PM, Tue 8 Dec 2026** (3 days left).

## Live

| What            | Where                                                                                   |
| --------------- | --------------------------------------------------------------------------------------- |
| Live app        | https://haatmilao.vercel.app (Vercel Hobby, account `arnob-hres`, project `haatmilao`)  |
| Code            | https://github.com/niloypaul17/Idea-Prototyping-and-App-Showcasing (branch `main`)      |
| Database + auth | Supabase project "Jarvis 5.0 & ICPRSET", ref `hgvqfpjllyqdpzcursum`                     |
| AI              | Edge Functions `ai-writer` + `ai-assistant` (Gemini, 3 models, one retry when overloaded; Groq fallback once `GROQ_API_KEY` is added) |
| Logo + brand    | `brand/` (usage guide in `brand/README.md`, board slides in `brand/board/`)             |
| Screenshots     | `docs/screenshots/<width>/` (375, 414, 768, 1440)                                       |
| Claude skills   | Superpowers (all) + ECC skills, hooks off, project only (`.claude/settings.local.json`); rules in `CLAUDE.md` → Skills |

## Demo accounts (password = `DEMO_PASSWORD` in `.env.local`, never committed)

Circle code **AIUB26** (AIUB Campus). All demo emails end in `@haatmilao.test`:
`mitu.demo` (Mitu Rahman), `rafi.demo` (Rafi Hasan, recursion/DS/C++, walks Kuril → Kuratoli),
`nusrat.demo` (Nusrat Jahan, Figma), `tanvir.demo` (Tanvir Ahmed, drives to Banani),
`sadia.demo` (Sadia Islam, blood donor), `arif.demo` (Arif Chowdhury, bus from Bashundhara).
Nusrat is the **circle admin** of AIUB26 (made by the seed script).

**Main admins (demo emails for now):** `arnob.admin@haatmilao.test` (Arnob Sarker Supta) and
`niloy.admin@haatmilao.test` (Niloy Paul), same password. They see **Admin panel** in the sidebar and in Settings.
When the owner gives the real emails, run once (SQL editor or `npx supabase db query --remote --yes "..."`):
```sql
insert into public.app_admins (email) values ('REAL-ARNOB-EMAIL'), ('REAL-NILOY-EMAIL');
delete from public.app_admins where email like '%.admin@haatmilao.test';
```

## Commands (in the project folder; in a fresh terminal first run `$env:Path = "C:\Program Files\nodejs;" + $env:Path`)

| Task                                | Command                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Run locally                         | `npm run dev` → http://localhost:5173                                                                  |
| Build / lint                        | `npm run build` · `npm run lint`                                                                       |
| Publish to the live site            | `npx vercel deploy --prod --yes`                                                                       |
| Apply new database migrations       | `npx supabase db push --remote --yes`                                                                  |
| Deploy the AI function              | `npx supabase functions deploy ai-writer --remote --no-verify-jwt --use-api --yes`                     |
| Quick scan: SQL rules test (rolled back) | `npx supabase db query --remote --yes -f tests/sql/quick_scan.test.sql` (no output = all checks passed) |
| Deploy the AI assistant            | `npx supabase functions deploy ai-assistant --no-verify-jwt --use-api --yes` (run by the owner with `!`) |
| Re-seed demo data (safe to repeat)  | `node scripts/seed-demo.mjs`                                                                           |
| End-to-end backend test             | `node scripts/e2e-flow.mjs`                                                                            |
| End-to-end Opportunities test       | `node scripts/e2e-opportunities.mjs` (apply, private CV, shortlist; cleans up after itself)            |
| Haatmilao AI evaluation (24 cases)  | `node scripts/eval-assistant.mjs` → `docs/eval/assistant-eval.json` (last: 24/24)                     |
| Unit tests (127)                    | `npm test`                                                                                             |
| Deploy the games function           | `npx supabase functions deploy games --no-verify-jwt --use-api --yes` (redeploy whenever a file in `_shared/games/` changes) |
| Games: SQL rules test (rolled back) | `npx supabase db query --remote --yes -f tests/sql/games.test.sql` (no ERROR = pass)                   |
| End-to-end games test (server)      | `node scripts/e2e-games.mjs` (Rafi plays all 6 with perfect answers; repeats, bad answers, summary, leaderboard) |
| Play a game through the real screens | `node scripts/play-ui.mjs https://haatmilao.vercel.app <game id> <out.png>` (as Mitu; all six games; the first play of the day is scored) |
| One phone screenshot                | `node scripts/shot.mjs <url> <out.png> [selector] [width]` (signs in as Mitu; reports sideways scroll) |
| Privacy / moderation / admin SQL tests | `npx supabase db query --remote --yes -f tests/sql/<privacy|moderation|admin|admin_reads_circles>.test.sql` (no ERROR = pass) |
| End-to-end ban test                 | `node scripts/e2e-admin.mjs` (bans and unbans a throwaway account, deletes it after)                  |
| Deploy the ban function             | `npx supabase functions deploy admin-ban --no-verify-jwt --use-api --yes`                             |
| Tours: SQL rules test (rolled back) | `npx supabase db query --remote --yes -f tests/sql/tours.test.sql` (no output = all checks passed)     |
| End-to-end Tours test               | `node scripts/e2e-tours.mjs` (Mitu plans a tour, Rafi sees the invite; deletes the tour after)         |
| E2E: delete account / spare / twins | `node scripts/e2e-delete-account.mjs` (throwaway account) · `node scripts/e2e-spare.mjs` · `node scripts/e2e-twins.mjs` |
| End-to-end Relay Chain test         | `node scripts/e2e-relay.mjs` (the demo user with most credits sends, two others carry)                 |
| Security scans (free, local)        | `npm run security` → `security-reports/` (git-ignored); report `docs/security/REPORT.md`. ZAP needs `npm run build && npm run preview` running first (localhost only) |
| Games anti-cheat: SQL test           | `npx supabase db query --remote --yes -f tests/sql/games_anticheat.test.sql` (no ERROR = pass) |
| Games anti-cheat: end to end         | `node scripts/e2e-games-anticheat.mjs` (as Sadia; needs a day she has not played yet; waits ~16 s for Handshake Beat) |
| Screenshot as someone else           | `SHOT_AS=arnob.admin@haatmilao.test node scripts/shot.mjs <url> <out.png> "" 375` |
| Screenshots + sideways-scroll check | `node scripts/screenshots.mjs [url] [widths]` e.g. `https://haatmilao.vercel.app 320,375,414,768,1440` |

## Built and working

- **7 Dec (later): one streak.** Helping and games share one streak (help or win a game each day). Code,
  tests (`tests/streak.test.ts`, `tests/sql/one_streak.test.sql`) and migration `20261210090000_one_streak.sql`
  written; the migration needs the owner's OK to push to the live database, then deploy the app and
  `ai-assistant`. ZAP second run: clean except `style-src 'unsafe-inline'` (accepted, REPORT finding 8).

- **7 Dec: cards and Active now.** Feature cards now name Niloy and Arnob; 6 new cards (games, Active now,
  Haatmilao AI, Tours, Opportunities, helping streak) on the welcome page, the sign-in icon ring and Home.
  Phone top bar: Active now opens into a pill every 6 s; its dot flashes only for something new.
  ZAP works now (Java path) and ran on localhost; the preview sends the live headers. 138 unit tests.

- **6 Dec (evening): security fixes live** (`docs/security/REPORT.md` findings 1, 3, 7 fixed and verified):
  security headers + CSP, CORS only for the app (`withCors`, `tests/cors.test.ts`), no CDN worker for photos.
  Ring on Home on every screen size. README is now the project report. AI evaluation re-run: 24/24, median 3.3 s.
  `scripts/shot.mjs` prints browser errors (a CSP block would show there). 136 unit tests.

- **6 Dec (later): owner's follow-ups**: new logo "Finder handshake" everywhere (`Logo.tsx` `LOGO_PATHS`, favicon,
  `public/icons/*-v3.png`, brand/); original Haatmilao AI icon (`AiGlyph` in `NowGlyphs.tsx`); floating rounded phone
  bars, the bottom one shrinks while scrolling down (`useCompactOnScroll`); Home ring back on phones; laptop Home
  without sidebar repeats. `SHOT_SCROLLING=1 node scripts/shot.mjs ...` shoots mid-scroll.

- **6 Dec: phone layout pass** (plan `planning/plans/2026-12-06-security-design-anticheat.md`): full-width bottom bar
  (Home, Nearby, Ask, My way, Profile with initials; selected icon fills in green; hides while scrolling down,
  `useHideOnScroll`), plain top bar with logo + Active now (red count badge) + AI; Quick scan row at the top of Ask;
  Home shows 4 tiles on phones (Send by relay, Spare minutes, Tours, Opportunities), the ring stays on laptops;
  calmer in-app background (no near layer, fainter); mono only for codes and ETAs; one 16 px card style; every
  map 16 px corners; no pill buttons; no purple; shorter copy.
- **6 Dec: Privacy policy `/privacy` and Terms and conditions `/terms`** (shared frame `LegalPage.tsx`).
- **6 Dec: games anti-cheat** (migrations `20261209090000_games_anticheat.sql` + `..091000_games_anticheat_grants.sql`):
  Safe or Not? cards come from the `games` function without answers (`safe-or-not-rules.ts` for the app, the bank
  stays on the server; checked: not in `dist/`); each round's answer is saved in `game_progress` before it is
  revealed and can't change (How Far? too); Handshake Beat needs a server start and real song time, and refuses
  too-even taps; Admin panel → Games shows the watch list (`game_watch_list()`). Credit cap unchanged.
- **6 Dec: security scanning** (`npm run security`, `docs/security/REPORT.md`): Gitleaks (history + dist), Semgrep
  CE, Trivy: clean; npm audit: 0 in the app, 4 moderate in build tools.

- **Minigames** (5 Dec; `/games`, `/games/:id`): six daily puzzles about Haatmilao's ideas: Relay Rush,
  Twin Trails, Spare Minutes Dash, Safe or Not?, How Far?, Handshake Beat. Same puzzle for everyone each Dhaka day
  (seeded); the first finished play counts, later plays are practice. The browser sends only the answer; the `games`
  Edge Function rebuilds the puzzle from `supabase/functions/_shared/games/` and scores it (`record_game_play`,
  migration `20261208090000_games.sql`). Game streak = days you WIN a game (visits never count); points: play up to
  10 + 5 for a win, +2 for the first visit of the day; bonus points at 3/7/14/30 days; +1 credit for every 7 game
  days in a row (at most one per 7 days); badges; weekly leaderboard per circle. Entries: colourful "Daily games"
  card on Home, Explore in the sidebar, Profile -> More, and Haatmilao AI can open it. `.vercelignore` uploads
  `supabase/functions/_shared/games/` (plain logic, no secrets) because the app imports it.
- **About**: spinning SDG wheel (17 goals, official colours, the 8 Haatmilao serves in full colour).
- **Backend** (`supabase/migrations/`): profiles, circles, posts, exact locations (only for the matched pair),
  chat messages + private chat photos, escrow credit ledger, QR handshakes, ratings, trips, presence, AI log.
  Strict RLS everywhere; matching, credits and handshake run in Postgres functions.
- **On-the-way matching** (`suggest_helpers`, `posts_on_my_way`): routes within 600 m, ranked by ETA, detour,
  skills, rating, verification, with a plain reason.
- **AI request writer** (`ai-writer`): Bangla/English/Banglish → category, title, details (first person), tags,
  urgency, minutes, credits, place, safety check, study hint. Gemini (3 models in turn), Groq fallback,
  7-day cache, 30 calls/hour per user, every call logged.
- **Screens**: welcome, sign in/up, circles (join/create), Nearby (map + list + filters), Ask (text/voice → AI card),
  request page (suggestions, accept, live chat + photos, QR handshake, rating), My way, Credits, Me (Proof of Help),
  About & impact (live numbers, SDGs).
- **Welcome + sign in (4 Dec)**: liquid theme lens (`ThemeLens.tsx`, `src/lib/lens.ts`): a soft liquid blob
  (a small oval of drops that melt together: marching squares + smooth curve, tested) that follows the cursor or finger, keeps
  changing shape, stretches a tail when moved, and has a thin clear-glass rim (bright edge, inner glow,
  highlight, soft shadow). Inside it shows the page in the other theme (a second inert copy of the page under
  `data-scope`; its ring is driven by the real one). Sign in / Sign up: the lens closes and the text fades
  away, the card ring spins up while each card folds into its icon tile (`FeatureRing` `leaving`), then the
  tiles glide onto the sign-in ring at the same angle (the top logo flies into the ring's middle first) (`src/lib/morph.ts` view transition, `IconOrbit.tsx`,
  `src/lib/orbit.ts`) and the buttons rise in. Back: the ring shrinks away, then the welcome page. Apple and
  Google buttons are shown only (no action yet). Back plays the same transition backwards
  (FeatureRing `arriveAngle`, IconOrbit `angleOut`). Email opens a glass sheet with the form (✕, Esc, tap
  outside or swipe down close it; the ring fades back behind it). All of this plays even with Windows
  "reduce motion" on. On phones a tap on a button never opens the lens.
- **Speed (4 Dec)**: measured with the CPU slowed 4x. Ring veil written to its own element, only the front
  3 cards animate their scenes, the closed lens copy is skipped (content-visibility), background effects
  drawn once per object, moving sign-in icons without live blur. Welcome idle 3 -> 21 fps, sign-in 8 -> 37.
- **Devices**: phones < 768 px use the competition design (375–414 px, bottom nav), checked down to 320 px;
  tablets/laptops get a side nav, wider pages, list + map split. No sideways scroll at any width tested.
- **Browsers**: 2023+ Chrome/Edge/Firefox/Samsung Internet/Safari; older ones see an "update your browser" note.
  16 px fields (no iPhone zoom), light colour scheme forced.
- **PWA**: installable, offline app shell, cached map tiles; reloads itself into new versions after a deploy.
- **Tours** (3 Dec, late night; `/tours`): plan a trip with friends. Plan a tour (name, where, first/last
  day, optional meeting point from the place search and time) → invite link `/tours/join/CODE` or the 8-letter
  code (signed-in only, up to 30 people; a link opened while signed out comes back after sign-in:
  `src/lib/afterLogin.ts`). Members only (RLS). Tabs: Plan (day by day with times), Checklist (who brings
  what, tick), Costs (who paid what, split evenly in whole poisha, "who pays whom": `src/lib/tours.ts`, tested;
  notes only, no money moves), People (leave, or the planner deletes). Tour credits (`confirm_tour_done`):
  after the last day members tap "We did it"; with 3+ people and more than half confirming (within 14 days)
  each confirmed member who joined before the start date gets +2 (ledger kind `tour`), at most once per tour
  and once per 30 days. SQL test `tests/sql/tours.test.sql` (rolled back) checks every rule.
  Migration `20261205090000_tours.sql`. Haatmilao AI knows Tours (`/tours` route allowed).
- **Calmer Home** (3 Dec, late night): four quick actions only (Ask for help, Map, Tours, Haatmilao AI);
  Spare minutes and Tours are also in Me's list; Opportunities and History stay in Me and the sidebar.
- **Water-drop opening, leaving animation, clearer glass** (3 Dec, late night): Haatmilao AI opens with a
  wave: thin rings of light spread from the bottom centre about halfway up the screen and fade (no drop,
  owner's choice), drawn on one canvas (`src/lib/wave.ts`) so phones stay smooth. Sign out / Delete account: the app blurs, the big animated logo appears with "Logging out" /
  "Deleting your account", then the welcome page shows and the logo flies onto its logo
  (`LeaveOverlay.tsx`). In-app glass: half the blur, less white; background shapes sharp (no blur).
- **Home ring + voice rebuild** (3 Dec, late night): Home has the welcome page's turning ring (7 cards, 5 in
  view, front card opens its screen: `FeatureRing` now takes `items` + `links`). Layout: one centred column
  below 1100 px, matched two-column grid above (was stretched at 768-1024 px). Haatmilao AI voice typing no
  longer uses the browser's speech recognition (one language at a time, missing or hanging on many phones):
  `useVoice` records a clip (MediaRecorder), stops after a 1.4 s pause (`src/lib/voice.ts`, tested), and the
  new Edge Function `voice-to-text` (Gemini, signed-in only, 30/hour, ~1 MB max, audio not stored) writes it
  down: Bangla, English and Banglish mixed, no language button. Replies type themselves out. Opening is now one
  smooth glowing sound-wave across the screen (gentler wave on phones). Checked end to end with a fake mic
  (Windows speech WAV): stopped by itself after 3.5 s, words exact, reply came back.
- **Home dashboard** (3 Dec, late night): `/` is now `Dashboard.tsx`: streak first, then Credits / Helped /
  Open near you, quick actions (Ask, Map, Spare minutes, Opportunities, Haatmilao AI, History), My way with the
  Route Twins count, In progress, Nearby now. Phones: one column; laptops: two (`.dash-grid` in index.css).
  The map moved to `/nearby` (streak + Opportunities cards removed from it). Tabs: Home, Nearby, Ask, My way,
  Me (Credits is on Home, Me and the sidebar).
- **Haatmilao AI redesign** (3 Dec, late night): opening sends a green glass water wave up the screen (two
  masked layers with flowing crests, frosted front layer, glass highlight on the crest), the app bounces a
  little (`.ai-bounce-me` on main, top bar, bottom nav, sidebar), then a floating glass panel (~27% of the
  screen) with a turning green gradient edge, soft glow and sound-waves on top. App stays visible; tap outside
  closes. Voice typing now explains errors (blocked mic, no speech, no internet, language) and keeps the words
  when a browser never marks them final. "VOICE বাংলা/English" button = the language the mic listens for.
  Fixed: glass blur was never shown in Chrome in assistant.css (build kept only -webkit-backdrop-filter).
  Frames check: `node scripts/shots-assistant.mjs <base> <dir>` (ASK=1 asks one question).
- **Route Twins** (3 Dec, night): on My way under the map, for trips saved as every day. Switch "Find Route Twins"
  on per trip; `my_route_twins()` (SQL, security definer) matches circle members' daily trips with start and end
  within 600 m and leaving within 20 min (Dhaka time). Returns first name, place names, time, mode, distances; never
  coordinates. "Go together?" → `ask_route_twin` (only for a real match, max 5 waiting) → `answer_route_twin`; full
  names after yes; a no hides you from each other. Women only: matched only with women, hidden from men; gender is
  self-declared once, kept in `private_details` (only you can read it). Demo pair: Mitu + Rafi (seed).
  Migration `20261204140000_route_twins.sql`. E2E: `node scripts/e2e-twins.mjs`.
- **Spare Minutes** (3 Dec, night): "Spare minutes" button on Nearby, sidebar row, `/spare`. Pick 5/10/15/30 min →
  open asks you can walk to, do and walk back from in that time (`fitSpareMinutes`, `src/lib/spare.ts`, 2 tests).
  Quick questions about a place (`place_questions` / `place_answers`): one-line answers, once each, not your own,
  max 5 open, close after 3 h, older answers fade. No credits (nothing to game). Migration
  `20261204130000_spare_minutes.sql`. E2E: `node scripts/e2e-spare.mjs`.
- **Delete my account** (3 Dec, night; moved to Settings, red buttons 4 Dec): Settings → red "Delete my account" pill → type DELETE → solid red "Delete forever". Edge Function `delete-account`
  checks the caller's own token, refuses while a help/relay is in progress (`account_blockers`), removes their CVs,
  CVs sent to their listings and their chat photos, then deletes the auth user (database cascades the rest).
  `posts.requester_id/helper_id` now `on delete set null` so the other person keeps their history.
  E2E on a throwaway account: `node scripts/e2e-delete-account.mjs`.
- **History** (3 Dec, night): `/history` (Me → History, sidebar). One timeline of asks, helps, offers, relay legs
  and applications with filters and counts (`buildHistory`, `src/lib/history.ts`, 3 tests).
- **Opportunities** (3 Dec, evening): `/opportunities` (sidebar on laptops; card on Nearby + row in Me on phones).
  Jobs | Internships | To-let tabs, search, filters (field, on-site/remote, paid only, rent, who a room is for;
  `filterListings` in `src/lib/opportunities.ts`, 4 unit tests), featured cover-flow row (tilts on phones).
  18 demo listings with made-up organisations, badged "Demo". Free apply: note + PDF CV (max 2 MB) to the private
  `cvs` bucket (`<listing>/<applicant>.pdf`), only the applicant and the poster can open it (2-minute links);
  demo listings save the note but take no CV. Poster sees applicants, opens CVs, Shortlist / Not this time,
  closes the listing. Anyone posts for free (`/opportunities/new`). Migrations `20261204110000_opportunities.sql`,
  `..111000_withdraw_application.sql`, `..112000_more_featured.sql`. E2E: `node scripts/e2e-opportunities.mjs`.
- **Haatmilao AI** (3 Dec): green "Haatmilao AI" button at the foot of the laptop sidebar, green "AI" chip in the
  phone top bar. Opening plays a full-screen glass wave burst (green glass wave + ring of light + glowing screen
  edges, sound-waves), then a slim full-width frosted bar at the bottom with an animated glowing glass edge; replies
  float above as glass bubbles. Mic = free browser voice typing (Bangla/English), waves grow while listening and it
  sends when you stop. Pure CSS/SVG (`src/components/assistant.css`). Server: `ai-assistant` with 5 safety layers
  (`_shared/assistant-guard.ts`, 14 tests): limits, crisis (999), personal data, harmful, prompt injection; output
  checked again (topic, links stripped, allowed actions only, drafts re-checked). Actions only after a tap.
  20 questions/hour per user. Eval 24/24. Knows Opportunities and can open it.
- **Helping streak** (3 Dec): card at the top of Nearby + flame chip in the top bar. +1 credit a day from 3 days in a
  row, +2 for 5 helping days in a Mon–Sun week; paid by a database trigger, once per day/week (unique index).
  `src/lib/streak.ts` (7 tests), SQL test `tests/sql/streak_bonus.test.sql` (rolls back).
- **Relay Chain** (3 Dec, late night): Ask → category Relay → "Deliver to" (OpenStreetMap search). On the request
  page "Plan the relay" calls the `relay-plan` Edge Function, which reads the circle's saved trips on the server
  (they stay private), runs the planner (`supabase/functions/_shared/relay.ts`, 8 unit tests) and shows a chain of
  up to 3 carriers with places and times. "Ask these carriers" holds the credits; each carrier says yes/no (a no
  refunds and re-plans without them); every hand-over is a QR handshake and each carrier is paid their share at it.
  Carriers see "Relays for you" on My way. Live via realtime. Tables `relay_hops`, `relay_declines`, `relay_codes`
  (migrations `20261204090000_relay.sql` + `..091000_relay_grants.sql`). End-to-end: `node scripts/e2e-relay.mjs`.
- **Themes + in-app logo** (3 Dec, night): Light / Dark / System in Me → Appearance (saved per browser, set before
  first paint, whole-page cross-fade when switching; System follows the device live). Dark mode in macOS style (neutral grays, blue primary
  button, gray push buttons and chips), dark map tiles. Animated handshake logo in the phone top bar and the laptop sidebar. Stay-signed-in
  settings made explicit in `src/lib/supabase.ts`. Plan for the rest: `planning/plans/2026-12-03-app-interior-and-innovations.md`.
- **Handshake logo** (3 Dec, night): the page opens with lines drawing two hands (green + graphite); they shake,
  then the lines become the logo; it rests and repeats every 9 s. Fixed a stray dark dot (round line-ends of
  undrawn hand lines; they now go fully transparent).
- **Welcome page v2** (3 Dec, late): Sign in / Sign up at the top; graphite Mac-style primary buttons; cover-flow
  ring with 5 cards visible, steady self-turn, every card animating on a loop, pause button; 3-step strip replaces the
  small live numbers (numbers stay on About); logo builds every time the page opens; motion works with Windows
  "Animation effects" off.
- **Welcome page v1** (3 Dec, evening): moving backdrop (fly-in, drift, tilt on phones / mouse on laptops; iPhone asks for
  motion on the first tap that isn't a button), logo builds itself on the first ever visit, 3D feature ring of 9 cards
  (auto-turn, swipe with momentum, tap a side card, arrows/keys; each card's scene plays when it reaches the front).
  Spec + the 2 other options on record: `docs/superpowers/specs/2026-12-03-welcome-glass-design.md`.
- **Liquid glass theme**: `glass` / `glass-strong` / `glass-lite` + `btn-primary` / `btn-glass` in `src/index.css`;
  floating glass tab bar and sidebar; still backdrop behind every screen. Rules in `planning/DESIGN_GUIDE.md`.
- **Tests**: `npm test` (Node's built-in runner, no extra package): ring maths, relay planner and more, 17 tests.
- **Logo**: A · Linked codes, full kit. App icons are `public/icons/*-v2.png` (rendered straight from `brand/` SVGs; iPhone uses the full-bleed `haatmilao-ios-icon.svg`). Fixed 3 Dec: icons had been exported as a plain white square.

- **Calmer Home, Profile + Settings, streak history** (3 Dec, late): Home drops the repeats (Open near you tile,
  quick actions); "Me" is now **Profile** (URL stays `/me`) with a "More" list and a gear; new **Settings**
  (`/settings`): your information, appearance, email, circles, about, sign out, delete account. Credits page shows
  the **helping streak**: now / best / helping days and a 12-week grid (`streakHistory` in `src/lib/streak.ts`,
  tested). Slim grouped sidebar. Plan: `planning/plans/2026-12-03-home-profile-settings.md`.

- **Active now + Quick scan** (3 Dec, late): `/active` lists helps, relay legs and tours still going on (`src/lib/active.ts`,
  tested; loaded once by `ActiveProvider`); `/scan` lists open requests near you from any circle that shares them
  (migration `20261205100000_quick_scan.sql`: `open_nearby`, new post visibility rule, `quick_scan`, `set_open_nearby`;
  SQL test `tests/sql/quick_scan.test.sql`, passed 3 Dec on the live database). Ask has the "Also show to people nearby"
  switch. Buttons: `NowButtons.tsx`. Migration applied 3 Dec.
  Plan: `planning/plans/2026-12-03-active-now-and-quick-scan.md`.
- **Admin panels** (4 Dec, evening; spec `docs/superpowers/specs/2026-12-04-admin-panels-design.md`,
  plan `planning/plans/2026-12-04-admin-panels.md`):
  - **Privacy:** other people's credit balance is hidden (column grants on `profiles`; `my_credits()` gives your own).
    Admins never see email, credits, locations, trips, chats, gender, CVs or AI requests (`tests/sql/privacy.test.sql`).
  - **Report and block** (everyone): Report on requests, chat messages, people, listings, tours and Spare Minutes
    questions (`ReportSheet.tsx`, one shared glass `Sheet.tsx`). A report keeps only the reported words, never who
    reported or the chat. "Also block": blocked people's posts disappear both ways; Settings → Blocked people → Unblock.
    Migration `20261206100000_moderation.sql`, test `tests/sql/moderation.test.sql`.
  - **Circle admin** (`/circle-admin/:id`, Settings → Admin → Manage <circle>): numbers for the week, reports
    (Hide or Dismiss), members (make admin / member, remove; a circle always keeps one admin), announcements
    shown at the top of Home (`Notices.tsx`, can be closed).
  - **Main admin** (`/admin`, `/admin/user/:id`): app numbers, a notice for everyone, people (search by name),
    ban / unban with a reason (Edge Function `admin-ban`; Supabase Auth ban + `bans` table + database guards),
    every circle (manage, delete after typing its name), every open report. Banned people see a "suspended" screen
    with the reason. Main admins can't be banned. Migration `20261206110000_main_admin.sql`, tests
    `tests/sql/admin.test.sql`, `scripts/e2e-admin.mjs`.
- **Testing mode** (4 Dec, night; plan `planning/plans/2026-12-04-testing-mode.md`):
  - **Registration is closed** by the database: trigger `registration_guard` on `auth.users` refuses every new account
    unless a main admin let that email in once (`allow_signup(email)`; demo emails are on the list). Migration
    `20261207090000_registration_closed.sql`, test `tests/sql/registration.test.sql`. Test scripts get invites
    automatically (`scripts/lib/env.mjs`). Existing accounts sign in as before.
  - **Popup** "Haatmilao is in testing" on the welcome and sign-in pages (`TestingNotice.tsx`, once per visit).
    All buttons stay (owner: don't hide buttons); a sign-up attempt says registration is closed.
  - **Terms and privacy** page `/terms` (linked from the popup and About).
  - **To open registration later:** `drop trigger registration_guard on auth.users;` and `TESTING = false` in
    `src/lib/testing.ts`.

## Not built yet (in order)

1. **Spare Minutes**: "I have 10 free minutes at the library" → quick asks nearby.
2. **Route Twins**: people with the same daily route (`repeat_daily` trips) find each other; women-only option.
4. `/unslop` full pass on every screen after the innovations.
5. Evaluation script (AI accuracy + response time from `ai_requests`) for ICRPSET.
6. README as a short project report (problem, solution, architecture, AI method, evaluation, SDGs, setup, screenshots).
7. Small user test (3–5 people), real-phone test on mobile data, demo video (40 s–2 min), Drive folder, submission.

## Waiting on the user


- [ ] Groq API key → Supabase **Edge Functions → Secrets** as `GROQ_API_KEY` (steps in TOMORROWS_PROMPT.txt)
- [ ] Supabase **Authentication → URL Configuration**: Site URL `https://haatmilao.vercel.app`; redirect URLs
      `https://haatmilao.vercel.app/**` and `http://localhost:5173/**`
- [ ] Logo: keep A (recommended) or ask for 3 new concepts
- [ ] Check ICRPSET registration + payment (its deadline was 2 Dec) and that the team entry matches the repo
- [ ] iPhone: delete the old Home Screen icon and add it again (Safari → Share → Add to Home Screen) to get the fixed icon
- [ ] One-time hard refresh on own devices (Ctrl+Shift+R; on phone close all tabs and reopen) to drop the old offline copy

## Known issues / notes

- Games: after the 6 Dec anti-cheat, How Far? distances can still be computed from the map pins, Relay Rush and Spare Minutes Dash can be solved by a program, and the Safe or Not? bank is in the public repo. Watch list in Admin → Games is the backstop.

- Supabase Free pauses after 7 days idle: open the app before demo day.
- Free Supabase email only reaches team members, so email confirmation is off.
- Gemini Flash sometimes says "high demand"; the function falls back to other models (and Groq once the key is set).
- Lint: 9 style warnings (setState in effects, fast-refresh exports), no errors.
- Someone on the live site posted "General greeting and connection" (Adda, marked urgent, ~104 km away). Real data,
  not demo data: leave it, or remove it from the Supabase table editor before the demo.
- GitHub pushes do not auto-deploy (repo is on niloypaul17's account); publish with the Vercel command above.
- **Home panels, sidebar reveal, own icons** (3 Dec, late): In progress / Nearby now are matching frosted panels (equal height on laptops), My way sits under Credits / Helped. The sidebar hides Active now + Quick scan on Home and slides them open elsewhere (`.now-reveal`). Both buttons use our own icons drawn from the logo (`src/components/NowGlyphs.tsx`, masters in `brand/icons/`). Not yet checked on a real phone.
