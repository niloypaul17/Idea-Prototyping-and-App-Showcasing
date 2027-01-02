# Project Details

The single source of truth for this project: team, accounts and decisions. (Note, 9 Dec 2026: the JARVIS and ICRPSET competitions and their deadline no longer apply; the app now continues for real-life use. The competition sections below are kept only as history.) Update it whenever a decision is made.
The idea itself (problem, features, SDGs, build tiers) is in [IDEA.md](IDEA.md).
Last updated: 2026-12-03 (Day 2)

## Project

| Field            | Value                                                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name             | **Haatmilao** (Bangla হাত মেলাও, "shake hands"). Tagline: "Every help starts with a Haatmilao."                                                                                 |
| One-line pitch   | Location-based peer help that rides along your day: relay chains, spare minutes, route twins and on-the-way matching, each confirmed by a QR handshake and paid in time credits |
| Full idea        | [IDEA.md](IDEA.md)                                                                                                                                                              |
| Logo             | _To do: `/logo-design:logo-design` (SVG, favicon, PWA icons)_                                                                                                                   |
| Design direction | _To do: 5 lines in [DESIGN_GUIDE.md](DESIGN_GUIDE.md)_                                                                                                                          |

## Team

| Competition                     | Team         | Members                                                                                                           |
| ------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------- |
| JARVIS 5.0 (AIUB Computer Club) | Solo, Senior | Niloy Paul, 23-51773-2, 23-51773-2@student.aiub.edu (active ACC member)                                           |
| ICRPSET 2026 (IEEE RUSB)        | 2 members    | Niloy Paul, 23-51773-2, 23-51773-2@student.aiub.edu · Arnob Sarker Supta, 23-52080-2, 23-52080-2@student.aiub.edu |

## Competitions

### JARVIS 5.0: Idea Prototyping & App Showcasing (AIUB Computer Club)

Official page: https://jarvis.aiubcc.org/idea-prototyping-and-app-showcasing-jarvis-5-0/ (rules verified 2 Dec 2026)

- **Track 3:** Peer Skill-Swap & Micro-Help Hub. **Category:** Senior (IDs 24-XXXXX-3 and older).
- **Team:** solo or duo, max 2, both in the same category (a mixed team competes as Senior).
  - Only active AIUB Computer Club members can enter.
  - One project per person or duo.
- **Platform:** mobile-first web app. It must be shown at 375–414px or on a real phone, and horizontal scrolling or a broken layout is penalised.
- **It must work:** real logic only, no static UI, Figma or slides.
  - No cloned repos, unmodified templates or tutorial projects.
  - AI coding help is allowed, but every file must be explainable in Q&A.
- **Deadline:** **11:59 PM, 8 Dec 2026.** Registration and submission are one form, with no partial entries and no later updates.
- **Submit:**
  - demo video, 40s–2min
  - public GitHub repo (a ZIP is allowed)
  - live URL, APK or run instructions
  - all in one Google Drive folder set to "Anyone with the link can view"
- **Live round, 5 minutes:**
  - 3 minutes of demo and pitch
  - 2 minutes of Q&A with code inspection
  - bring your own phone, laptop, chargers, adapters and a mobile hotspot
  - localhost is allowed only if it starts immediately
  - the app must launch instantly and work on mobile data
- **Judging (100):** Mobile UI/UX & responsiveness 30 · Functionality & technical execution 30 · Problem relevance & innovation 20 · Pitch & Q&A 20.
- The organisers may change the rules without notice, so re-check the page before submitting.

### ICRPSET 2026: Project Showcasing Competition (IEEE University of Rajshahi Student Branch)

Posts: https://www.facebook.com/share/1HBrCiymFu/ · https://www.facebook.com/events/1831762428039188/ · https://www.facebook.com/events/1165858632673907/ (Facebook login needed) · Registration form: https://docs.google.com/forms/d/e/1FAIpQLScpHxtWoEFdqrOXEKg8QQeJUyFj1g_bYva-kTfti_3aKqnVdA/viewform (deadline 2 Dec 2026)

- **Segment:** Hardware or Software. We enter **Software**.
- **When and where:** 8–9 Dec 2026, Jamal Nazrul Islam Academic Building, University of Rajshahi.
- **Team and fee:**
  - teams of 2–4
  - fee per person: BDT 255 for IEEE members, 305 for non-members
  - registration counts only after the payment is verified
- **On the day:**
  - bring the project, your own equipment and a **multiplug**
  - refreshments and certificates for everyone
- **Prizes:** BDT 9,000 in total (4,000 / 3,000 / 2,000). The judges' decision is final.
- **Contact:** Md. Jabir Mahmud Limon, Chairperson, IEEE RUSB, ieeerusb@gmail.com, 01827118916.
- **What to show** (no official criteria are published):
  - technical depth and a clear problem
  - a working AI component
  - **measured results**: AI accuracy and relevance, response time, user test
  - clear SDG impact

## Build requirements

1. **Mobile-first:**
   - 375–414px, no horizontal scroll, bottom navigation
   - follow [DESIGN_GUIDE.md](DESIGN_GUIDE.md) and run `/unslop` on each screen
2. **Keys:**
   - Supabase URL + publishable key go in `.env.local` (`VITE_` variables)
   - `GEMINI_API_KEY` / `GROQ_API_KEY` are **only** Supabase Edge Function secrets, never in client code
3. **Database:** SQL migrations in `supabase/migrations` with tables, indexes and strict RLS.
4. **AI:** one Edge Function.
   - Gemini first, Groq fallback on an error or rate limit
   - a friendly error message
   - a per-user rate limit and caching to stay free
5. Compress images before upload.
6. **Structure:** `src/components`, `src/pages`, `src/hooks`, `src/lib/supabase.ts`, `src/lib/ai.ts`, `src/types`.
7. **Pages:** landing, login/signup, protected routes, map/home, post, relay tracking, chat, wallet, profile, About/Impact (problem, solution, SDGs).
8. Loading, empty and error states everywhere.
9. A seed script with realistic demo data, plus an evaluation script that outputs AI metrics.
10. **README as a short project report:**
    - problem, solution, features, architecture
    - AI method and evaluation, SDGs
    - setup, live URL, screenshots
11. Run `npm run build` after each step. Pull before pushing.
12. **Priorities:** polish ONE core flow perfectly, strong mobile design, visible working AI.
13. Work step by step, tell the user what to do manually, ask if anything is unclear, and guide the push to GitHub and the Vercel deploy.

**Strict free rule** (from the original brief): no credit card, no paid plans, no paid APIs, no paid UI kits, no trials that auto-charge. Stay inside free-tier limits. If anything needs payment, stop, say so and suggest a free alternative.


## Live demo kit 

- [ ] Phone with the app installed as a PWA, tested on mobile data
- [ ] Laptop, chargers, adapters, **mobile hotspot**, **multiplug**
- [ ] Two demo accounts logged in (requester + helper), seed data loaded
- [ ] Supabase project awake (free projects pause after 7 days idle)

## Stack (all free)

React 19 + Vite 8 + TypeScript 7 + Tailwind CSS v4 · Supabase Free (Auth, Postgres + RLS, Realtime, Storage, Edge Functions) · Gemini API free tier (Groq fallback) · OpenStreetMap + Leaflet · Vercel Hobby · vite-plugin-pwa (to add) · optional APK via PWABuilder

Details: Supabase Auth with email/password + Google · Gemini flash model (supports images), Groq as a text-only fallback · Vercel auto-deploys from GitHub.

Reference: [Supabase docs](https://supabase.com/docs) and [pricing](https://supabase.com/pricing) · [Gemini API](https://ai.google.dev/gemini-api/docs) and [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) · [Groq](https://console.groq.com/docs) · [Vite](https://vite.dev/guide/) · [Tailwind](https://tailwindcss.com/docs) · [Leaflet](https://leafletjs.com/) · [Vercel pricing](https://vercel.com/pricing) · [Capacitor (optional APK)](https://capacitorjs.com/docs) · Original brief: [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md)

## Accounts and keys

| Service                                                 | Status                                                      | Where the key lives                                                       |
| ------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------- |
| GitHub (Arnob-HRes, collaborator on niloypaul17's repo) | Done                                                        | —                                                                         |
| Supabase Free                                           | Done                                                        | URL + publishable key in `.env.local` (connection tested 2 Dec)           |
| Google AI Studio (Gemini)                               | Done, tested 3 Dec (AI writer works end to end)             | Supabase Edge Function secret only                                        |
| Groq (recommended)                                      | To do: add secret `GROQ_API_KEY` (faster, backup to Gemini) | Supabase Edge Function secret only                                        |
| Vercel Hobby (arnob-hres)                               | Done 3 Dec: live at https://haatmilao.vercel.app            | VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY in Vercel (public values only) |

Never paste keys into chat or commit them.

**Local tools (done 2 Dec):** Node.js LTS + npm, Git (as Arnob-HRes), Supabase CLI (`npx supabase`), VS Code extensions: ESLint, Prettier, Tailwind CSS IntelliSense, ES7+ React snippets, GitLens, Error Lens (listed in `.vscode/extensions.json`). `.env.local` is created from `.env.example` and git-ignored.


## Decisions log

- 2 Jan 2027, late (owner): words can stand on a custom background in posts and stories. Our own Dhaka drawings, any colour, or an own photo; only the name is saved, so it costs no storage.
- 2 Jan 2027, night (owner): videos in posts start by themselves when scrolled to, without sound until a tap.
- 2 Jan 2027, evening (owner): the top of Home has dots, not icons; it stays in place and blurs while stories and feed slide over it; page headers are lower. No pause button for animations anywhere (owner); people who turn on "reduce motion" in their phone still get a still picture.
- 2 Jan 2027 (owner): posts have no limit on length or size except the free plan: 30 files of any kind, 20,000 letters, originals untouched, a clear stop before 1 GB. A story video is at most 90 seconds, the person chooses which. Saved posts are private, the author is not told.
- 2 Jan 2027 (owner): the top of Home changes on phones only. The location is used for the temperature only: asked after a tap, rounded to about 11 km, never stored; "helpers nearby" stays off. Weather from MET Norway: free, no key, and no rule found against ads later (Open-Meteo's free plan is for non-commercial use only).
- 24 Dec 2026 (owner): posting must not make people wait. The window closes at once, the upload runs on in the app, a card shows the progress. The phone sends the files, so the app has to stay open until they are up; a website cannot promise more on an iPhone.
- 24 Dec 2026: music only from our own list of 336 songs at Wikimedia Commons (public domain, CC0, CC BY), with artist and licence shown. No famous film or pop songs: they need a paid licence. Left out: covers of protected tunes, recordings with unclear rights, NC/ND/SA licences.
- 24 Dec 2026: post looks and story layouts use our own shapes (ribbon, kite, marigold, fan, stairs, weave), not another app's.
- 24 Dec 2026 (owner): iPhone first, main quality for photos and videos with HDR. How, inside the free 1 GB and about 5 GB downloads a month: the feed shows a good copy, the original opens in full screen and in stories on HDR screens; originals up to 50 MB a file, stop at 700 MB in total, the daily clean-up keeps the newest 500 MB; copies always stay. New free library: mediabunny (MPL-2.0).
- 24 Dec 2026 (owner): the AI chat must not look plain: painted wave, marigold, coloured cards, solid background. No second set of buttons for something the tabs already do.
- 24 Dec 2026: SQL tests run on a throwaway local database (PGlite), never on the live one.
- 24 Dec 2026: unused files are deleted daily: game files nobody uses after 2 days, files of refused games after 30 days, relay photos after 30 days once the relay is over and no theft report is open.
- 24 Dec 2026: an edit of a live game is a draft until an admin approves it; the game stays online meanwhile.
- 24 Dec 2026: a shared trip leaves out its first and last 200 m.
- 24 Dec 2026: nothing goes on, inside or faded over the SDG wheel (UN rules); the icons sit beside it.
- 24 Dec 2026 (owner): stay on Vercel for now; remind the owner later about Cloudflare (Vercel's free plan is non-commercial only).
- 24 Dec 2026 (owner): a recorded trip stays on the phone; the person may share it with the tour group at the end. Tours only.
- 24 Dec 2026 (owner): "helpers nearby" stays off, no location stored (closes the open point of 23 Dec).
- 24 Dec 2026 (owner): add Umami, page counts only, together with new Privacy and Cookies text.
- 24 Dec 2026: no Neon (login rules, live chat, files and functions are built on Supabase); no Cloudflare R2 for now (card question not confirmed); Supabase Auth is already used.
- 24 Dec 2026 (owner): story cards get smaller again, 2 to 3 on a screen (replaces "big on every device"); Create button is glass again, without the WebGL engine; Haatmilao AI leaves the side bar.
- 23 Dec 2026 (owner, plan approved): section name Events; rickshaw-art colours; recovery code for chat history; order = look, pages, Events, private chat; release after release without asking. English/Bangla switch on every device; narrower phone side bar; use the liquid-glass kit.
- 23 Dec 2026: glass only on controls, prepared in the background; not ready in 0.6 s = the kit's plain look for that visit. Laptop bars are not loaded on phones.

- 22 Dec 2026 (owner): on phones welcome, sign in and sign up are one page like the video; no headline text, steps, cards or footer there. Broad waves, not thin lines. The corner logo animates.
- 22 Dec 2026 (owner): the six-colour ribbons were too much; keep the welcome calm, two slim lines in the logo colours.
- 22 Dec 2026: railway, bdtickets and similar sites stay even if people must fill in the trip there. Never open sites that block or check visitors with a script, so nobody gets banned (owner). Phone welcome = ribbons, own design inspired by a video the owner sent. Apple button is shown as "coming soon" only (replaces the 7 Dec "no Apple" decision; real Apple sign-in needs a paid account).
- 22 Dec 2026: tour chat stays end-to-end encrypted (a plain chat was tried and reverted: owner wants encryption and every old message kept). Leave works for everyone; admin can delete a tour in any state.
- 2026-12-15: Colours set by the owner: light Soft Ivory #FAF8F3 / Midnight Black #08090B / warm ivory #FAF5EC / deep teal #0F5E58 / coral #E8583B (neon lime and sage were replaced the same day); dark Indigo #0B1325 / Celadon #A9CDBE / Gold #F2B53A. Lime and gold are fills only; text and icons use `--color-accent-strong`. Colour picker removed. To-let: 1+ photo required, in-app chat per enquiry (not end-to-end locked), Call button only if the poster ticks the box (number given by `listing_phone` on tap, 20 an hour). Game comments: plain text, no links, 20 s apart; stars shown only beside a comment the person wrote.
- 2026-12-13: Name **Shabash points** (শাবাশ) instead of Kudos/credits. Points set by AI + server, never typed. Community games hub: anyone signed in can upload, every game/edit reviewed by an admin; browser games only as one html file in a no-network sandbox; downloads zip/apk 45 MB or allow-listed links; VirusTotal free key optional. Gemini: light model first for chat and small tasks.

| Date       | Decision                                                                                                                                             | Why                                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 2026-12-07 | No more test code emails: tests never create accounts (scripts/lib/env.mjs refuses unless ALLOW_TEST_SIGNUP=1) | Owner: Gmail works, don't test it more so it is not banned |
| 2026-12-07 | Tour calls end when nobody is left; the server works out the length (end_tour_call); ended calls can't be joined | Owner request |
| 2026-12-07 | Profile photos in a public `avatars` bucket (256 px JPEG, own folder only, 300 KB cap) | Free (about 20 KB each), shown next to names |
| 2026-12-07 | A chat background photo stays on the phone only (localStorage), never uploaded | Keeps the encrypted chat private; costs nothing |
| 2026-12-07 | My way stats use straight-line km between a trip's start and end and say "about"; CO2 vs car at 0.17 kg/km, bus 0.10 | Only real data, honest labels |
| 2026-12-07 | Main font preloaded in index.html (Vite plugin in vite.config.ts) | Welcome page text waited for the font on slow 4G |
| 2026-12-07 | Free check: Supabase Free, Vercel Hobby, Gmail SMTP, Gemini and Groq free tiers, Google OAuth, OSM tiles, free STUN; all npm packages open source (MIT, Apache-2.0, BSD, ISC, OFL; react-leaflet Hippocratic-2.1) | Rule: 100% free |
| 2026-12-07 | New Google accounts confirm their email with a 6-digit code (EmailCodeGate); the database accepts it only from a code session (JWT amr) | Owner: every new account must get a verification code and window |
| 2026-12-07 | Codes go out through Gmail SMTP (free, about 500/day); address and app password only in the shell at config push | Supabase's built-in mailer reaches only team members and ignores templates |
| 2026-12-07 | Tour calls are WebRTC phone to phone (up to 6), signals encrypted with the tour key over Supabase Realtime; free STUN; optional free Cloudflare TURN via the `turn-credentials` Edge Function | Free, end-to-end encrypted, no media server |
| 2026-12-07 | Tour map stays on free OpenStreetMap tiles, softened with a CSS filter; CARTO tiles rejected | CARTO now answers "API key required" |
| 2026-12-07 | Chat look (background, one-tap emoji) is shared by the whole tour and any member can change it | Like Messenger; one look for everyone |
| 2026-12-02 | Commit and push as Arnob-HRes                                                                                                                        | User's own account; added as collaborator                                                                          |
| 2026-12-02 | TypeScript + Tailwind v4 + oxlint                                                                                                                    | Matches the brief; fast and free                                                                                   |
| 2026-12-02 | Supabase CLI as a dev dependency (`npx supabase`)                                                                                                    | Global npm install is not supported by Supabase                                                                    |
| 2026-12-02 | Build to the unslop rules from the start, then run `/unslop` on each finished screen                                                                 | Judges penalise generic AI-looking UI; UI/UX is 30 points                                                          |
| 2026-12-03 | No Firebase: Supabase + Vercel instead                                                                                                               | Firebase free plan can't run server functions or (for new projects) file storage without a card                    |
| 2026-12-03 | No Android Studio; PWA on Vercel, optional APK via PWABuilder                                                                                        | Live URL is enough for JARVIS; Android Studio is a ~10 GB setup with no scoring benefit                            |
| 2026-12-03 | Live URL will be `<name>.vercel.app` (free), no custom .com                                                                                          | A .com costs ~$10–15/year and needs a card                                                                         |
| 2026-12-03 | Idea chosen: location-based peer help network, declared under JARVIS Track 3                                                                         | Covers both preferred tracks (campus flow + micro-help); on-the-way matching is the innovation                     |
| 2026-12-03 | Name: **Pashe** (replaces the working name "Sathi")                                                                                                  | User's pick; no existing app found with this name                                                                  |
| 2026-12-03 | Any campus or community (circles), and help beyond campus: ride, tour, adda, work/business, jobs, blood, relief                                      | User asked for a vast app; one engine, so extra categories cost little                                             |
| 2026-12-03 | Location is central: blurred location until matched, on-the-way corridor matching, geofenced circles                                                 | Main innovation and privacy by default                                                                             |
| 2026-12-03 | Time credits only, no money in the app; OpenStreetMap + Leaflet; SOS via share sheet + 999 call                                                      | Keeps the project 100% free (no payment gateway, Google Maps billing or SMS)                                       |
| 2026-12-03 | Build in tiers (see IDEA.md); Tier 1 demo core first                                                                                                 | Judges score what works; each tier ends in a working app                                                           |
| 2026-12-03 | PROJECT_CONTEXT.md restored word for word as an archive of the original brief                                                                        | Nothing from the original brief should be lost; current details stay here                                          |
| 2026-12-03 | Name: **Haatmilao** (replaces Pashe)                                                                                                                 | User's pick; zero web results, haatmilao.com and .app unregistered; the QR handshake is the app's main action      |
| 2026-12-03 | Idea = mix: keep the help network, add Relay Chain, Spare Minutes, Route Twins, QR Handshake                                                         | User wants an app unlike current ones; no consumer app found for relay chains or spare-minute matching             |
| 2026-12-03 | Demo flow = 2-hop Relay Chain with QR handovers; backup = Ask → on-the-way helper                                                                    | Shows the most unique feature to judges                                                                            |
| 2026-12-03 | Tiers set the build order; calendar dates are only a guide                                                                                           | User: keep working, do not wait for the dates                                                                      |
| 2026-12-03 | Matching, credits and handshake live in Postgres functions (SECURITY DEFINER, RLS everywhere)                                                        | One source of truth, safe from client tampering, free (no extra server)                                            |
| 2026-12-03 | Exact location only for the matched pair; everyone else sees a ~200 m area                                                                           | Privacy by default for students meeting strangers                                                                  |
| 2026-12-03 | AI writer: Gemini (3 models tried in turn), Groq fallback, 7-day cache, 30 calls/hour per user                                                       | Stays inside free limits; Gemini Flash was overloaded during testing                                               |
| 2026-12-03 | Email confirmation off in Supabase Auth                                                                                                              | Free Supabase email only reaches team members; verified badge comes from .edu/.ac.bd emails instead                |
| 2026-12-03 | Chat photos in a private Supabase Storage bucket, compressed to ~200 KB in the browser                                                               | Saves mobile data and the 1 GB free storage                                                                        |
| 2026-12-03 | Temporary app icon = logo concept A (linked codes) until the team picks a logo                                                                       | The PWA needs an icon now; easy to swap                                                                            |
| 2026-12-03 | Deploy with the Vercel CLI from this PC (`npx vercel deploy --prod`), not GitHub auto-deploy                                                         | The repo belongs to niloypaul17; the CLI needs no access to his account. `.vercelignore` keeps .env files out      |
| 2026-12-03 | Logo: **A · Linked codes**, Haat green #0f7a4d, Inter Tight SemiBold wordmark (outlined)                                                             | The only concept built from the app’s own action (QR handshake + relay links); clear at 20 px, small cut for 16 px |
| 2026-12-03 | Responsive: phones (<768 px) keep the 375–414 px design + bottom nav; tablets/laptops get a side nav, wider pages and a list+map split               | Competition judges at 375–414 px; the same app must still look right on any device and browser                     |
| 2026-12-03 | Supported browsers: 2023 or newer (Chrome/Edge 111+, Safari 16.4+, Firefox 128+, Samsung Internet 22+); older ones see an "update your browser" note | Tailwind v4 needs these; a clear message beats a broken page                                                       |
| 2026-12-03 | App icons rendered straight from `brand/` SVGs, versioned `-v2` names; iPhone icon full-bleed                                                        | The export tool lost the ring cut-outs (white square on iPhone); new names stop phones keeping the broken icon     |
| 2026-12-03 | Service worker registered by the app (src/lib/pwa.ts) with skipWaiting + auto reload                                                                 | Pages showed the old cached build after a deploy until a second reload                                             |
| 2026-12-03 | Build with Superpowers (all skills) + ECC skills; ECC on for this project only, hooks off; paid-API ECC skills banned (list in CLAUDE.md)            | Both are MIT and local (free); a set workflow (brainstorm → plan → build → verify); ECC hooks would slow every tool call |
| 2026-12-03 | Welcome page + liquid glass theme, built with hand-written CSS 3D + SVG (no libraries); Motion (~35 KB) and Three.js (150 KB+) kept as options | User wanted a premium Mac-like, animated look; option 1 is free, light on mobile data and fully explainable. Spec: docs/superpowers/specs/2026-12-03-welcome-glass-design.md |
| 2026-12-03 | Primary buttons graphite (not green); welcome motion ignores "reduce motion" (gentler drift + pause button) | User: "why are the buttons still green", wants Mac-like premium. Motion was invisible because Windows "Animation effects" is off on this PC |
| 2026-12-03 | Welcome logo morphs into a line-drawn handshake (Lucide icon paths, ISC, split into a green and a graphite hand) and back, every 8 s, in pure CSS | User found the hand-drawn SVG hands and the 3D emoji "cheap"; wants small animated hands, one green, one dark graphite, made from the logo's lines. Line style matches the app's icons |
| 2026-12-03 | Relay Chain planned on the server (Edge Function `relay-plan` + shared, unit-tested `_shared/relay.ts`): up to 3 carriers, 600 m corridor, fewest hops then earliest arrival; hand-over points between carriers blurred to ~200 m; credits held once and split per hop, paid at each QR hand-over; a "no" refunds and re-plans without that person | Others' trips stay private (only first names, place names and times leave the server); one tested planner used by tests and server; payment tied to proof of hand-over |
| 2026-12-03 | `service_role` gets only the table reads the planner needs (+ execute on `store_relay_plan`); `store_relay_plan` is not callable by users | This project gives the server role no table access by default ("permission denied for table posts"); least privilege, and a plan can only come from the planner |
| 2026-12-03 | Helping streak pays +1/day from a 3-day run and +2 for 5 helping days a week, by a database trigger with a unique index per day/week | Bonus can't be paid twice or claimed from the browser; streak shown first on Nearby as the user asked |
| 2026-12-03 | In-app assistant named "Haatmilao AI": Gemini free tier (Groq as backup), 5 safety layers on input and output, actions only as buttons the person taps | User asked for an app-only AI with "4 or 5 filters" that can do actions; nothing happens without a tap |
| 2026-12-03 | Haatmilao AI opens with a full-screen glass wave burst and lives in a slim full-width bottom bar (no box); voice typing uses the browser's free speech recognition | User wanted a Siri/Galaxy-AI-like full-screen wave animation, green glow, a short full-width bar and a mic, all free |
| 2026-12-03 | Opportunities (jobs/internships/to-let) free to post and apply; CVs only as PDF ≤ 2 MB in a private bucket readable by applicant + poster; demo listings use made-up organisations, badged "Demo", and never take a CV | No copyright or impersonation risk, nobody's CV goes to a fake company, all free |
| 2026-12-03 | Delete account through an Edge Function (server key stays on the server): own token only, type DELETE, refused while someone counts on you; files removed first; `posts.requester_id/helper_id` set to null so the other person's history stays | Safe, permanent, and fair to the people you helped |
| 2026-12-03 | Spare Minutes = asks that fit your time and walk + quick place questions (no credits for answers) | Turns waiting time into help without anything to game; answers fade so the "pulse" stays current |
| 2026-12-03 | Route Twins matched in SQL (`my_route_twins`), opt-in per daily trip, 600 m / 20 min; women-only uses a self-declared gender in a private table, hides women-only trips from men; full names only after both say yes | Trips never leave the database; safety first for women commuters, as the idea promised |
| 2026-12-03 | Home dashboard is the first screen; the map moves to /nearby; tabs Home/Nearby/Ask/My way/Me | Owner asked for one place to see everything; streak still comes first |
| 2026-12-03 | Haatmilao AI: water-wave opening + small app bounce, then a floating panel (~1/4 screen) instead of a full-screen veil | Owner: the full-screen colour swipe and veil felt wrong; wanted green glass water and a short floating panel |
| 2026-12-03 | In CSS write only `backdrop-filter` (build adds -webkit-) | Writing both made the build drop the standard one, so Chrome showed no blur |
| 2026-12-03 | Voice typing = record a clip + Gemini speech-to-text (voice-to-text Edge Function) instead of the browser's SpeechRecognition | Owner: mic stuck, not listening on phones, wanted Bangla + English + Banglish together; browser recognition is one language at a time and missing/flaky on many phones. Same free Gemini key |
| 2026-12-03 | Haatmilao AI opening = one smooth glowing sound-wave across the screen (not water) | Owner: "one sound wave that goes the whole screen with smooth" |
| 2026-12-03 | Home shows the welcome page's feature ring | Owner asked for the 5-card ring on Home |
| 2026-12-03 | Haatmilao AI opening = a water drop falling into still water, rings spreading across the screen (replaces the sound-wave) | Owner: "imagine a water drop falling in water... make it like that" |
| 2026-12-03 | Sign out / Delete account: app blurs, big animated logo + "Logging out"/"Deleting your account", then it flies onto the welcome page's logo | Owner described this transition |
| 2026-12-03 | In-app glass clearer (half the blur, less white), background shapes not blurred | Owner: "more like glass and less foggy... background less blurry" |
| 2026-12-03 | Tours: members-only trip planning (plan, checklist, cost notes, people), join by invite link or 8-letter code, max 30 people | Owner asked for a tour planning section with groups inside the app |
| 2026-12-03 | Tour costs are notes only, split evenly, with a "who pays whom" suggestion; no money moves in Haatmilao | Keeps it free and safe; credits stay time credits, never money |
| 2026-12-03 | Tour credits: +2 each when the tour is done (3+ people, >half confirm after the last day, within 14 days); only confirmed members who joined before the start; once per tour, once per 30 days | Owner: "everyone will earn credits for completing successful tour"; the limits stop fake tours made to farm credits |
| 2026-12-03 | Home keeps four quick actions (Ask, Map, Tours, Haatmilao AI); Spare minutes and Tours added to Me | Owner: "make sure it does not look like too much is going on; simple and premium" |
| 2026-12-03 | Haatmilao AI opening: only the wave (rings spreading across the screen), no falling drop, droplet or glow | Owner: "i dont want the water drop to show just the wave animation" |
| 2026-12-03 | The wave starts from the middle of the AI panel, rings thicker, and travels through the whole page (past the top) in about 1 s | Owner: thicker wave, middle down where the AI is, "let the wave go through the whole page" |
| 2026-12-03 | The opening wave is drawn on one canvas (src/lib/wave.ts), not giant CSS rings; the bending-glass band is dropped | Owner: phone had problems on tapping AI. Measured: CSS rings painted at full size (~6000 px across at 3x) halved the frame rate (14 fps, 0.5 s freezes); canvas: ~28 fps, same look |
| 2026-12-03 | Wave back to the first look: thin 2 px rings from the bottom centre, about halfway up, the first version's smooth slow-down; the panel rises without a blur | Owner: "make it like before... thin and goes half way... center the bottom" and smooth. Measured ~40 fps, worst frame 50 ms |
| 2026-12-03 | Dark mode follows macOS: neutral system grays instead of warm graphite, blue default button (#0a84ff), gray push buttons and selected chips, blue focus ring | Owner: "the buttons are not good colors, make it mac like" (the old dark primary was a silver button with dark text, and selected chips turned near-white) |
| 2026-12-03 | Dark mode: selected chips, segments (Appearance, My way, New post, Tour) and the sidebar's current page are green, not gray | Owner: "the selected button is dark and hard to see, make it like green in darkmode". Deeper green so white text stays readable |
| 2026-12-03 | Home shows each thing once (no Open near you tile, no quick actions); Me renamed Profile (URL /me kept for the AI guard); new Settings page; Credits shows a 12-week streak history; slim grouped sidebar | Owner: home repeats things, "what is me", wants Settings with log out / delete / information / mode, can't see streak history on Credits, thinner sidebar in a sensible order. All UI only, free |
| 2026-12-03 | Glass clearer again in both themes: diagonal shine, see-through middle, 6 px blur, bright top and bottom edges; dark glass is a see-through dark tint, not a light-gray fill | Owner: "why is it misted, I told you to make it more glassy". The macOS dark change had made dark glass 45-90% solid light gray |
| 2026-12-03 | Light mode: the backdrop behind the app at full strength (was 60%), richer green/amber washes, a soft shadow under each object, object fill 75% white; dark mode unchanged | Owner: "make the background more visible in light mode" |
| 2026-12-03 | Home ring: about 15% smaller cards on a shorter stage, and the row bends up like a smile (outer cards rise 34 px and tilt along the curve); the welcome page ring stays flat and full size | Owner: "make the ring a little bit small and band like smiling shape so it feels like bending upwards" |
| 2026-12-03 | Home ring smile curve removed; the ring is the same flat ring about 10% smaller, stage and cards in the same proportion as the full ring | Owner: "it looks bad and there is cut off issues, make it like before but a little bit small" |
| 2026-12-03 | Active now (/active) and Quick scan (/scan): big buttons on Home, small ones in the phone top bar and the laptop sidebar. Quick scan shows your circles' open requests plus requests from other circles whose author switched on "Also show to people nearby" (default on for urgent/blood); anyone nearby can accept those; exact spot still only for the matched partner | Owner asked for both, easy to find on every device; chose opt-in + urgent (old requests stay circle-only) and Home + top bar placement |
| 2026-12-03 | Home bottom: In progress and Nearby now are matching frosted panels (macOS widget style: icon + count header, rows on an inset sheet, credits as a green capsule), equal height side by side on laptops; My way moved under Credits / Helped beside the streak; no extra buttons (no repeats) | Owner disliked that part: uneven columns, background shapes showing through the cards, plain look |
| 2026-12-03 | Sidebar: Active now and Quick scan hidden on Home (Home has the big buttons) and slide open on every other screen | Owner: "must not stay in the left bar when in home... pop in with smooth animation" |
| 2026-12-03 | Own icons for Active now (the logo's two linked squares, woven, + a live dot) and Quick scan (the rounded square as a ripple around a dot), made with /logo-design; masters in brand/icons/, component NowGlyphs.tsx | Owner: the stock Activity / Radar icons looked AI-generated |
| 2026-12-04 | Welcome: liquid theme lens. A second, inert copy of the page in the other theme is cut to a soft blob that follows the cursor (finger while touching); a peek only, the saved theme does not change. Theme CSS also works under data-scope="dark\|light" | Owner asked for a premium liquid cursor reveal; a backdrop-filter invert was cheaper but not the app's real dark mode |
| 2026-12-04 | Sign in / Sign up: the welcome feature cards morph into a turning icon ring around the logo (view transition started by src/lib/morph.ts because the app uses BrowserRouter); page = Back, switch button, ring, Apple / Google (shown only, no action) / Email (glass sheet with the form) | Owner's design; Apple/Google to be decided later |
| 2026-12-04 | Concentric corners everywhere (inner radius = outer − gap): icon cards 24/12 px, panels 22 → sheet 14, segments 10 → 6 and 12 → 8, bottom-bar Ask 10, sidebar rows 10, QR card 28/12 | Owner: "maintain concentric border radius throughout the whole project" |
| 2026-12-04 | Home on phones: no Active now / Quick scan tiles and no My way card (already in the top and bottom bars); laptops unchanged | Owner |
| 2026-12-04 | Haatmilao AI: the panel rises 0.2 s after the wave starts (was 0.7 s); the wave keeps going while it rises; focus at 0.6 s | Owner: the AI should come while the animation runs |
| 2026-12-04 | Welcome lens: metaball blob (main drop + 3 sloshing drops + 2 trailing drops), clear-glass rim drawn with plain SVG strokes (no blur filters) | Owner: "not a soft blob like liquid … just a circle"; strokes are cheaper to redraw every frame |
| 2026-12-04 | Lens, fold, page change and the sign-in ring all play even with "reduce motion" on (like the rest of the welcome page); lens has no gloss spot, scale 60 on laptops (was 70) | Owner's PC has Windows animations off: the lens froze into a big round "camera lens", the fold was skipped and the ring stood still |
| 2026-12-04 | Phones: the lens never opens for a touch that starts on a button or link, and otherwise only after the finger moves 10 px or rests 220 ms | Owner: Sign in / Sign up were hard to press because of the blob |
| 2026-12-04 | Leaving for sign in / up, the top logo flies into the middle of the card ring while the cards fold into icons | Owner asked for the logo to animate into the middle |
| 2026-12-04 | Testing mode: no new accounts (database trigger; a main admin can let one email in), a testing popup on welcome and sign in, a Terms and privacy page | Owner: "no more users can register", "make sure I will not get sued", "make sure everything is free" |
| 2026-12-04 | No buttons or features hidden in testing mode (Sign up, Apple, Google stay); a sign-up attempt shows "Registration is closed" | Owner: "don't hide buttons and features" |
| 2026-12-04 | Admin panels: circle admins (per circle) + two main admins (Arnob Sarker Supta, Niloy Paul) listed by email in `app_admins`; demo emails until the owner gives real ones | Owner: "both, a circle admin and a main admin for me" |
| 2026-12-04 | Privacy first: admins see only what was reported (a snapshot of the words) and public profiles; never email, credits, locations, trips, chats, gender, CVs or AI requests; reporters stay anonymous | Owner: "users can only see their private information" |
| 2026-12-04 | Other people's credit balance became private (column grants + `my_credits()`) | Found while checking privacy: any member could read anyone's balance |
| 2026-12-04 | A hidden request stays visible to its author and matched partner (marked hidden), so a help in progress isn't broken | Ruling during the build |
| 2026-12-04 | Banned people can't post, accept, or send chat messages (database trigger), and their sign-in is refused (Supabase Auth ban); main admins can't be banned | Ruling during the build |
| 2026-12-04 | Admin screens reuse the app's own parts (tour-page tabs, Home number tiles, sign-in glass sheet with its slide) | Owner: "make sure the design alignments and the animations go with everything" |
| 2026-12-04 | Lens is a small oval (main drop + two side drops on a slowly turning axis that leans with the motion; ~125 x 95 px on laptops, 115 x 87 on phones) | Owner: "smaller and more oval" |
| 2026-12-04 | Back from sign in = the way in, backwards: bar and buttons sink while the ring settles to its start size, icons glide onto the folded tiles with the logo in the middle, then the tiles open into cards, the logo flies home and the text returns; the logo rests while it flies home, then its hands -> logo loop carries on from the finished logo (loop started at 60 %, -5.4 s) | Owner: "make the same as if they come back" and "the logo does not animate after coming back"; restarting the loop from 0 % would hide the logo |
| 2026-12-04 | Speed (measured, CPU slowed 4x): ring veil strength written to a veil element (not a CSS variable on the card); only the front 3 cards play scenes; the closed lens copy is skipped (content-visibility); background shadows/blur drawn per object, not on moving layers; sign-in icons and fold tiles drop the live background blur (still clear glass) | Owner: "it is lagging sometimes". Phone-speed: welcome idle 3 -> 21 fps, scroll 4 -> 21, sign-in 8 -> 37 |
| 2026-12-04 | The sign-in ring's middle logo runs the same hands -> logo loop (LogoAssemble `bare fromRest`), starting on the finished logo | Owner: "let the logo in the middle of the ring also animate" |
| 2026-12-04 | Sign in / up transition in two parts: on the welcome page the cards fold into icon tiles on a spinning ring (0.7 s), then a view transition glides them onto the sign-in ring at the same angle; Back plays a 0.32 s exit, no view transition | Owner: "the transition is not good"; one long card → icon view transition looked like a jump |
| 2026-12-05 | Minigames: six original daily games about the app's ideas; the game streak counts only days you win a game (visits give +2 points, never streak); +1 credit per 7 game days in a row, at most one per 7 days; first play of the day counts, the rest is practice; scored on the server from the answer only | Owner: "the strick will not be just opening the app by wining the games", "+1 credit after 7 days in a row ... with a strict cap", "make all games fully" |
| 2026-12-05 | The app imports the shared game rules from `supabase/functions/_shared/games/`, so `.vercelignore` uploads that one folder (plain logic, no secrets); the rest of `supabase/` stays off Vercel | Ruling: the first deploy failed without it |
| 2026-12-05 | Code review fixes: a person's plays are stored one at a time (lock in `record_game_play`, migration `20261208100000`), so answers sent together can't pay a milestone twice; the app sends the day of the puzzle it showed and the server refuses another day with 409 (nothing stored) so midnight can't use up a play; a finished game is sent once | Fresh code review of the minigames (0 critical, 4 important, all fixed) |
| 2026-12-05 | The top-bar streak chip stays the helping streak; the game streak shows on the Games card and page (not merged into one chip) | Ruling: two different streaks in one chip would confuse people |
| 2026-12-06 | Phone layout: all 7 ideas (calmer in-app shapes, top bar = logo + Active now + AI, Quick scan inside Ask, 4 Home tiles on phones instead of the ring, mono font only for codes and ETAs, one 16 px card style and map corners, the + labelled Ask, shorter text) | Owner: "all 7" |
| 2026-12-06 | Bottom bar "C": full width and solid (not floating glass), icon + label, the selected icon fills in and turns green, Profile shows your initials, Active now count badge red, bars hide while scrolling down | Owner picked C (mix of Instagram and Facebook) |
| 2026-12-06 | Welcome background keeps following the mouse | Owner: "keep this as it is" |
| 2026-12-06 | No pill buttons (controls 10 px, tags 6 px; switches and avatars stay round); no purple anywhere (games card glow now deep green); rating star is an icon or words | Owner's no-vibe-coded list |
| 2026-12-06 | Separate Privacy policy (/privacy) and Terms and conditions (/terms) pages, linked from the testing popup, About and Settings | Owner asked for both pages |
| 2026-12-06 | Games anti-cheat options 1, 2, 4, 5: Safe or Not? answers stay on the server (app bundle has no bank), round-by-round answers locked before each reveal (How Far? too), Handshake Beat real-time + too-even-taps checks, Games watch list for main admins, credit cap unchanged | Owner: "anti-cheat 1 2 4 5" |
| 2026-12-06 | Security tools: npm audit, Gitleaks, Semgrep CE (--metrics=off), Trivy, OWASP ZAP (localhost only) via `npm run security`; no Bandit/pip-audit (no Python) | Owner approved installing; all free and local |
| 2026-12-06 | Security headers (CSP etc.) and Edge Function CORS restriction are proposed, not applied, until the owner OKs them | Owner's security rule: no silent changes to security-sensitive code |
| 2026-12-06 | New main logo "Finder handshake" (B v2): two offset L brackets around one shared square, everywhere (app, favicon, app/PWA icons v3, brand files); old mark kept in `brand/old-linked-codes/` | Owner picked B; v1 (closed frame + square) looked like Square's logo, so the brackets were offset to make it original |
| 2026-12-06 | Haatmilao AI gets its own icon (`AiGlyph`: the logo's brackets + three small squares); no "sparkles" anywhere | Owner: "replace the ai logo too with original one" |
| 2026-12-06 | Phone bars back to floating rounded glass; the bottom bar shrinks (narrower, shorter, no labels) while scrolling down and grows back on scroll up or stop; top bar always shows | Owner: "pill shaped like before ... smaller when scroll down and big when scroll up or stop" |
| 2026-12-06 | Home: the turning ring on every screen size (phones, tablets, laptops); the laptop My way card stays removed | Owner: "i want the ring in the pc and other" |
| 2026-12-07 | One streak for helping and games: a streak day = helped someone or won a daily game (`streak_at`, migration `20261210090000_one_streak.sql`). Help bonus +1 from day 3 is paid only on days you help; weekly +2 still needs 5 helping days; game milestones and the 7-day game credit use the same streak. Shown the same on Home, Credits, Games and the sidebar | Owner: "make it one unified streak"; credits stay tied to helping so games can't farm them |
| 2026-12-07 | Feature cards (welcome ring, sign-in icon ring, Home ring) show Niloy and Arnob instead of made-up names; 6 new cards: Daily games, Active now, Haatmilao AI, Tours, Opportunities, Helping streak (Home: 13 cards, each opens its screen, AI opens the assistant); the ring turns at 6 s per card whatever the count | Owner: names to Niloy and Arnob, add every new feature to the cards |
| 2026-12-07 | Phone top bar Active now: every 6 s the icon opens into a pill saying "Active now", then closes; the dot or count on top flashes only when something is new since you last opened Active now (seen list kept on the device, `hasUnseen` in `src/lib/active.ts`) | Owner asked for the pill and the flash-only-when-new dot |
| 2026-12-07 | ZAP fixed and run: Java added to the scan's PATH; `npm run preview` sends the live security headers so ZAP checks what production sends | ZAP's first run never started |
| 2026-12-06 | Security fixes applied: CSP + X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy in `vercel.json` (inline scripts moved to `public/boot-*.js`); Edge Functions answer browsers only on the app's address (`_shared/cors.ts`); photo compression no longer loads a CDN worker | Owner: "everything you need to do ... free and safe" |
| 2026-12-04 | Delete account buttons are red: the Settings entry is a light-red pill, "Delete forever" is solid red (faded until DELETE is typed) | Owner: "make the delete now button a color"; the grey text link was hard to find |

| 2026-12-09 | Competitions (JARVIS 5.0, ICRPSET 2026) and their deadline are dropped; the app continues for real-life use, no fixed deadline | Owner decision |
| 2026-12-12 | v2: Kudos + trust levels replace credits; relay trust-gated with proof; exact address hidden in a vault, shared per person; RAG + AI in every feature, phased | Owner decision |
| 2026-12-12 | NID cards: not stored (no free verification, big breach liability). Optional later: admin checks it once, we keep only a flag + salted hash | Advice, owner to confirm |
| 2026-12-13 | Welcome, sign-in, About, Privacy and Terms describe the community app; ring cards = Help, Games, Tours, Jobs, To-let, points, streak, proof, AI | Owner: plan changed, public pages must match; Relay/Spare/Twins/Blood/Active live inside Help |
| 2026-12-15 | Colours: light ivory #F3EEE9 + charcoal #171717 + orange; dark obsidian #0E0E10 + pearl #F3F4F6 + orange. Text on an orange fill is white (light) or charcoal (dark), orange text uses a darker orange, so contrast passes | Owner request; vibrant #F4770B on ivory is only 2.4:1 |
| 2026-12-15 | Hotels: real places from OpenStreetMap + search links to booking sites; no prices or "offers" (no free live price source) | Owner chose "real hotels + search links" |
| 2026-12-15 | Tour chat stays our own ECDH P-256 + AES-256-GCM design; no Signal Protocol claim (libsignal is AGPL, not browser-ready, no outside audit). Supabase Storage is the blob store (locked bytes only). Join-link secret after the # opens old keys at once; deleted when a member leaves | Free, honest, works today; owner wanted to read history at once |
| 2026-12-15 | No cookie banner: only strictly necessary storage, no analytics. Any future optional tracking must be off until consent | Cookie policy at /cookies |
| 2026-12-28 | The AI stops no post and no story: what it marks is blurred with the reason, and people tap to see it | Owner's decision. Reports still hide a post after three |

- 16 Dec (owner): stories show as ticket-stub banners, not circles; profile is a "community passport" (cover, photo left in a bubble curve, bio, info, links, ticket stub, route-line Proof of Help; no Instagram tabs); GIFs = our own stickers + a GIF from the phone (no GIF service: Tenor is shut, GIPHY charges); photos come from the phone's picker + camera (a website cannot list the gallery). Order: ring, profile, attachments, story editor.
- 16 Dec: phone GIFs are left out (the AI check cannot read GIF, and nothing unchecked is shown). Stories keep our own animated stickers. Shabash points on a profile are shown only to the owner. Deploy feed-scan before db push.
- 16 Dec, decision (owner): the AI check is optional only for words-only posts, on by default; photos, videos and stories are always checked. Three reports still hide a post.
- 22 Dec, decision (owner): tickets work like Book a stay: the seller's own site sells; the app takes no money and shows no fares.
- 23 Dec, decision: Events keep the tables tours / tour_members / tour_items (new columns event_type, rsvp, extra_guests, food_choice, position, qty, unit, url); only words and addresses changed. Only tours earn Shabash points. Bottom bar has words under the icons (replaces "icons only" of 16 Dec, for every age).
- 23 Dec, decision: a private chat is one more event type ('direct') on the same tables, so there is one chat to maintain. Only after a handshake; when it is removed or someone is blocked, sending stops and old messages stay readable. It can be archived, not deleted. Haatmilao AI is not in private chats.
- 23 Dec, decision (owner): chat history on a new phone opens with a recovery code; the server keeps only the locked backup key.
- 23 Dec, open: location for "helpers nearby" stays off until the owner decides.
- 24 Dec, decision (owner): the phone bottom bar shows icons only (replaces the 23 Dec rule; the words stay for screen readers). No quick buttons on Home on phones. Story cards are big on every device.
- 24 Dec, decision: the glass kit's WebGL engine is off (src/lib/plainGlass.ts). Measured: Home 33-45 frames a second with it on a normal laptop, 61 without; "Create" froze up to half a second. Kit files are unchanged.
- 24 Dec, decision (owner): the posting card is solid, not glass. Other glass stays clear.
- 24 Dec, decision: "sound off" means the sound is really taken out of the file before it is sent, not only muted while playing.
- 24 Dec, decision: a post goes up when its small copies are checked; originals join after the AI has read them too. An original that is not allowed takes the post down.
- 24 Dec, decision: a song needs a licence somebody checked, or an age that makes it free. No film songs, also not when a site says they are free.
- 24 Dec, decision: a list that opens over a card gets the class "pop" (rule in src/index.css), so the next card never covers it.
- 24 Dec, decision (owner): Haatmilao AI opens from the bottom edge with the light from the owner's iPhone recording (burst, clear bubble) into a small colourful chat held by a small face (the black box was boring). It opens a page by itself only when told to ("open games"), never after a question. A profile change can also be posted; that is off until chosen.
- 25 Dec, decision (owner): phone bottom bar is Home, Messages, Help, Games, Events, Profile. Jobs and More are gone; the menu button in the top bar opens the side bar, which only has what is not on Home.
- 25 Dec, decision: one place to choose the community (top bar on phones, side bar on PC). The feed follows it.
- 25 Dec, decision: photos and videos in the feed are never cut. Only a look the author chose (Kite, Marigold...) cuts them.
- 25 Dec, decision: the small picture of a post is read by the AI like the big one, so the AI check is always deployed before the database accepts small pictures.
- 25 Dec, decision: others do not see who reacted to a story, only its author does.
- 27 Dec, decision (owner): the untouched original of every photo and video is always kept, any length. The free 1 GB is the only wall; near it new files are refused with a clear message.
- 27 Dec, decision (owner): while waiting for approval of a private event people see only its name, type, date and the admin's name.
- 27 Dec, decision (owner): feed tabs are Handshakes, Following, Public, inside the chosen community, or everywhere with "All communities".
- 27 Dec, decision (owner): the back button goes one level up (topic, Settings, Home).
- 27 Dec, decision: read replicas and database auto scaling need a paid plan, so they are not built; free substitutes and docs/SCALING.md instead.
- 27 Dec, decision (owner): planning/ and CLAUDE.md are in the public GitHub repository again (replaces the 7 Dec rule). Never write a password or key in them.
- 27 Dec, decision: events that exist today keep asking before someone joins from a post, until their admin chooses Open.
- 28 Dec, decision: someone who never chose a community starts on "All communities". People you shook hands with are only in the Handshakes tab, also when you follow them.
- 28 Dec, decision: deleting a community deletes only the posts made for that community; posts for others too stay, without a community.
- 28 Dec, decision: a post goes up when its copy is read by the AI; its original joins when that is read too. An original that breaks the rules takes the whole post down and the author is told.
- 28 Dec, decision: the last 100 MB of the free gigabyte stay empty; nothing is deleted to make room, admins are told at 70, 85 and 95 %.
- 28 Dec, decision: an event has one of three entries: old (from before: a post asks), Open or Private. After a refusal one waits 24 hours, at most 3 tries. Cards in posts are read from the real event, job or room each time, so they are never out of date.
- 28 Dec, decision: tuition is a kind of listing, not a table of its own.
- 28 Dec, decision: chats are not windowed (50 messages at a time, jumping needs them); light rows leave it to the browser.
- 28 Dec, decision: layers (z-index) are written down in DESIGN_GUIDE.md, not renumbered; a few big figures are allowed off the scale.
- 28 Dec, decision: the hourly and daily limits of `at_most` are far above normal use (20 requests, 10 ads, 300 messages an hour); they stop scripts, not people.
- 28 Dec, decision: a new password signs out every other device.
- 28 Dec, decision: a block counts everywhere (events, ads, chats of ads, story answers); the blocked person is only told that it is over or not there.
- 28 Dec, decision: answers to a story's question get the check of a comment (length, no links), not an AI check; only the author reads them. The owner may still change this.
- 28 Dec, decision: the spare AI model is `gemini-3.5-flash-lite` (free); Google closed 2.5.
- 29 Dec, decision (owner): posts and stories are blurred only for nudity, for nothing else. Words alone are not checked. Reports still hide a post after three.
- 29 Dec, decision (owner): a shared link opens for people without an account, only to look at. Closed posts (community, handshakes, private accounts) stay closed; a help request shows its title only.
- 29 Dec, decision (owner): people can change their own posts, photos too. A changed photo or drawing is checked again, and until then only the author sees the post. Sexual pictures of children are refused completely; all other nudity is blurred.
