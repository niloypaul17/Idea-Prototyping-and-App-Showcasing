# Daily Log

One entry per working day, newest first. Written when the user says "stop for the day".

## Day 5: Sat 5 Dec 2026

**Done**

- **Minigames** (spec `docs/superpowers/specs/2026-12-04-minigames-design.md`, plan `planning/plans/2026-12-04-minigames.md`):
  - Six original daily games about Haatmilao's ideas: Relay Rush, Twin Trails, Spare Minutes Dash, Safe or Not?,
    How Far?, Handshake Beat. One new puzzle a day; the first play counts, later plays are practice.
  - Scored on the server (Edge Function `games`): the app sends only the answer.
  - Game streak counts only days you WIN a game; +2 points for the first visit a day (never streak); bonus points
    at 3/7/14/30 days; +1 credit for every 7 game days (at most one per 7 days); 12 badges; weekly circle leaderboard.
  - Colourful "Daily games" card on Home; Games in the sidebar and Profile; Haatmilao AI can open it.
- Active now in the phone top bar glows and has a glowing dot.
- Welcome blob removed; Nearby map smaller and rounded; spinning SDG wheel on About.
- /unslop pass on the game screens.
- Fresh code review: 0 critical, 4 important (double send in Twin Trails, milestone race, midnight, Handshake
  end), all fixed and tested.
- Checks: 127 unit tests, games SQL test, scripts/e2e-games.mjs, scripts/play-ui.mjs (all six games through the
  real screens on the live site). Deployed and pushed as Arnob-HRes.

**Not done / waiting**

- Owner to pick which phone design ideas (1-7) to apply.
- Cheating by script is still possible (puzzles are built in the browser); the plan to improve it is in
  `planning/TOMORROWS_PROMPT.txt`.
- Not yet tried on a real phone: the games (especially Handshake Beat timing), the glowing Active now.
- Still open from before: /unslop on the other screens, AI eval re-run, README report, user test, demo video,
  submission; owner's to-dos (admin emails, Groq key, Supabase URLs, ICRPSET check).

**Notes**

- Vercel failed once (195b35b): the app imports `supabase/functions/_shared/games/`, so `.vercelignore` now uploads
  that one folder (plain logic, no secrets).
- If a file in `_shared/games/` changes, redeploy both the `games` function and the app.
- Demo accounts Mitu, Rafi and Nusrat have real test plays, points and badges from today.

## Day 4: Fri 4 Dec 2026

**Done**

- Welcome and sign in polished (plan `planning/plans/2026-12-04-welcome-auth-polish.md`):
  - Liquid theme lens: a small oval blob with a clear-glass rim that shows the page in the other theme.
  - Sign in / Sign up: the cards fold into icon tiles on a spinning ring, then glide onto the sign-in ring.
    Back plays it backwards. The logo loop runs in the ring's middle.
  - Fixes: second sign in after coming back, PC lens, email sheet ✕, phone taps.
  - Speed pass (measured): welcome 3 → 21 fps, sign in 8 → 37 fps at phone speed.
- **Admin panels** (plan `planning/plans/2026-12-04-admin-panels.md`):
  - Report and block for everyone.
  - Circle admin (/circle-admin/<id>): reports, members, announcements.
  - Main admin (/admin): people, circles, reports, ban/unban with a reason, notice for everyone.
  - Main admins are Arnob and Niloy (demo emails for now). Banned people see a suspended screen.
  - Others' credit balances made private. Admins never see emails, chats, locations, CVs or credits.
- **Testing mode**:
  - Nobody new can register (database trigger; a main admin can invite one email).
  - "Haatmilao is in testing" popup on the welcome and sign-in pages. Every button stays visible.
  - Terms and privacy page (/terms), linked from the popup and About.
- Delete account: the Settings button and "Delete forever" are now red.
- All tests pass: 89 unit tests, the SQL tests and the e2e scripts (flow, admin, relay, delete account).
  Everything deployed and pushed as Arnob-HRes.

**Not done / waiting**

- Real admin emails from the owner (swap SQL in STATUS.md).
- Not yet checked on a real phone: the lens with a finger, the fold, the admin screens and the testing popup.
- /unslop full pass, AI eval re-run, README report, user test, demo video, submission.
- User: Groq key, Supabase URL configuration, ICRPSET registration check.
- `scripts/screenshots.mjs` still stops at "Delete my account" (the button moved to Settings).

**Notes**

- Owner: don't hide buttons or features in testing mode; only block registration.
- After a deploy the installed app (PWA) may show the old version until it is reloaded once or twice.

## Day 3: Thu 3 Dec 2026 (late session; the Day 2 heading below should read Thu, not Wed)

**Done**

- Dark mode made Mac-like: blue primary buttons, light-gray glass buttons, green for every selected button/tab.
- Home calmer, with nothing repeated (quick-action tiles removed; "open near you" folded into the Nearby heading).
- "Me" renamed **Profile**; new **Settings** page (your information, appearance, email, circles, about, sign out,
  delete account).
- **Streak history** (12-week grid, total, best) on Credits.
- Sidebar thinner (208/220 px) and in a clear order.
- Glass clearer, never misty (also in dark mode). Light-mode background more visible. Home ring a little smaller
  (the "smile" curve was tried and reverted at the owner's request).
- **Active now** (/active) and **Quick scan** (/scan):
  - Active now lists helps, relay legs and tours still going on (`src/lib/active.ts`, unit tests).
  - Quick scan shows requests near you from any circle whose author shares them ("Also show to people nearby";
    on by default for urgent asks). Migration `20261205100000_quick_scan.sql` and SQL test, both run on the live
    database.
  - Both are on Home (big tiles), in the phone top bar and in the sidebar. The sidebar hides them on Home and
    slides them open on other screens.
  - Our own icons, made with /logo-design from the logo (`NowGlyphs.tsx`, `brand/icons/`).
- Home bottom: In progress / Nearby now as matching frosted panels (equal height on laptops); My way beside the
  streak.
- 78 unit tests pass. Everything deployed to Vercel and pushed as Arnob-HRes.

**Not done / waiting**

- Not yet looked at on a real phone at 375/414 px: new top-bar icons (crowding?), panels, sidebar animation.
- /unslop full pass, AI eval re-run with the new pages, README report, user test, demo video, submission.
- User: Groq key, Supabase URL configuration, ICRPSET registration check.

**Notes**

- Owner's rules confirmed today: push every time without asking; glass must stay clear; everything free.
- The owner will say what to build next at the start of the next session.

## Day 2: Wed 3 Dec 2026

**Done**

- Idea and name: **Haatmilao** (হাত মেলাও), peer help that rides along your day. Planning files filled in.
- Accounts: Supabase (connected, CLI linked), Gemini (key as Supabase secret, tested), Vercel Hobby (`arnob-hres`).
- Backend: core migration (all tables, strict RLS, matching/credits/handshake functions, seed circle AIUB26) and
  chat-photos storage migration, both applied. AI writer Edge Function deployed and tested (Gemini model fallback).
  `scripts/e2e-flow.mjs` passes every step: join → AI → post → trip → suggestions → accept → chat → QR → rating.
- Frontend: every screen of the core flow, realtime status and chat, photo compression, voice input, PWA.
- Demo data: 6 demo people, 6 requests, 3 trips (`scripts/seed-demo.mjs`).
- Logo: concept A (Linked codes) chosen and redrawn with real cut-outs; full kit in `brand/` with board and guide.
- Deployed: **https://haatmilao.vercel.app**, checked at 320–1440 px on the live site.
- Responsive for every device: phones keep the 375–414 px design + bottom nav; tablets/laptops get a side nav,
  wider pages and a list + map split. Browser fixes (iPhone zoom, Samsung dark mode, old-browser notice).
- Fixed: sign-in jumping to /join; AI writing "The student needs…"; wallet "Held" label; app showing an old cached
  copy after a deploy (now reloads itself into new versions).
- Fixed late: all installed app icons (iPhone Home Screen, Android) were a plain white square because the icon
  export lost the ring cut-outs. Re-rendered from the brand SVGs as new `-v2` files, checked on the live site.
- Everything pushed to GitHub as Arnob-HRes and deployed to Vercel.

**Not done / waiting**

- Relay Chain, Spare Minutes, Route Twins (next).
- User: Groq key, Supabase URL configuration, logo keep/redo, ICRPSET registration check.

**Notes**

- Dates in ROADMAP are only a guide now; we are ahead and follow the tiers.
- Lesson: look at every exported icon after each export, not only the first time.
- Gemini Flash was overloaded in testing; Groq key will make the AI faster and safer for the demo.
- `planning/STATUS.md` added: one page with every URL, account, command, feature and open item.

## Day 1: Tue 2 Dec 2026

**Done**

- Git: repo commits as Arnob-HRes; added as collaborator on `niloypaul17/Idea-Prototyping-and-App-Showcasing`; first commit pushed.
- Installed Node.js v26.14.0 LTS, npm 11.21.3, all 6 VS Code extensions.
- Built the starter: React 19 + Vite 8 + TypeScript 7 + Tailwind v4 + Supabase client; Supabase CLI 3.5.0 as a dev dependency; `supabase init` done.
- Read the official JARVIS rules page; saved the brief and the verified rules in `planning/PROJECT_CONTEXT.md`.
- Created this planning folder: details, roadmap, design guide, daily log, tomorrow's prompt.
- Installed the logo-design plugin.

**Not done / waiting**

- Project idea not chosen yet.
- Supabase, Gemini, Groq and Vercel accounts not set up yet.
- Commits after the first one are local only, not pushed.

**Notes**

- Supabase Free pauses after 7 days idle: check it is awake on demo day.
- JARVIS live-presentation date is unknown; check it doesn't clash with ICRPSET (8–9 Dec).
