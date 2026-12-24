# Haatmilao

**Every help starts with a Haatmilao** (Bangla হাত মেলাও, "shake hands").

Haatmilao is a community app for the people of a campus, office or area in Bangladesh: help each other, play and share
games, plan tours, and find jobs, internships and rooms. Help is one part of it, and every help is confirmed face to
face with a **QR handshake** and thanked with **Shabash points, never money**. (Updated 24 Dec 2026; the sections below
still describe the first, help-only version in detail.)

**Live app:** https://haatmilao.vercel.app (installable on Android and iPhone; registration is closed during testing,
demo accounts on request)

**Demo video (1 min 41 s):** [media/Haatmilao-demo.mp4](media/Haatmilao-demo.mp4): the real app on a 390 px phone
screen, every feature, with original background music made in code. Recorded by `scripts/demo-video.mjs`.

**100% free stack:** free tiers only, no credit card anywhere.

| Welcome | Home | Nearby | Ask | My way | Daily games |
| --- | --- | --- | --- | --- | --- |
| ![Welcome](docs/screenshots/2026-12-06/welcome.png) | ![Home](docs/screenshots/2026-12-06/home.png) | ![Nearby](docs/screenshots/2026-12-06/nearby.png) | ![Ask](docs/screenshots/2026-12-06/new.png) | ![My way](docs/screenshots/2026-12-06/route.png) | ![Games](docs/screenshots/2026-12-06/games.png) |

## The problem

People who live, study or work near each other still use scattered Facebook groups and chats for help, games, trips,
jobs and rooms. There is no matching by place or trust, good posts get lost, and paid help shuts out students who
can't pay. Small help matters most: a forgotten charger, a fair CNG fare, someone to walk home with late.

## What Haatmilao does

A community app with five parts: **Help** (ask, find requests on your way, spare minutes, relays), **Games** (play and
upload community games, plus six daily games), **Events** (tours, parties and study groups with an encrypted chat; tours
also have a 3D map that can record a trip), **Jobs** and
**To-let** (listings posted by members). Help is detailed below, from the first version.

**Ask in your own words.** Type or speak in Bangla, English or Banglish ("amar charger ta Kuril e, library te lagbe").
The AI writer turns it into a clear request with a category, a time and Shabash points; you check it before posting.

**Help reaches the right people.** Requests show on a map of your community (campus or area), and go first to people who
are nearby or whose saved daily trip passes that way (on-the-way matching).

**Five ideas we did not find in any existing app** (search on 3 Dec 2026):

1. **Relay Chain:** something travels across the city hand to hand. Our own planner searches people's saved trips and
   time windows for the chain with the fewest hand-overs and the earliest arrival; every hand-over is a QR handshake.
2. **Spare Minutes:** "I have 15 minutes here" shows only asks you can finish in that time, near you.
3. **Route Twins:** people with the same daily trip can go together, with a women-only option.
4. **On-the-way matching:** help comes from people already going that way, not from someone making a special trip.
5. **QR handshake:** the helper scans the asker's code in person, which proves the help happened and earns Shabash
   points.

**Also in the app:** Shabash points and trust levels; one streak for helping and games; a community games hub; Active now and Quick
scan; urgent requests (such as blood) first on the map; Events with friends; a feed and stories (below); private chats; Opportunities (jobs, rooms, referrals,
private CV sharing); six daily minigames about the app's ideas; Haatmilao AI, an assistant that knows the app;
report, block and community moderation; an admin panel; light and dark mode; Privacy policy and Terms pages.

**Posts and stories.** Up to 10 photos and videos in a post, in one of 11 looks of our own (Ribbon, Kite, Marigold, Fan,
Stairs, Weave, Pile, Swipe, Film, Scrapbook, Mosaic); a tap opens them full screen and a swipe goes on to the next.
Several photos can be laid on one story sheet, each moved and zoomed in its shape. Both can have a part of a song (336
free songs from Wikimedia Commons, with the artist and licence always shown), tagged handshakes with both profile
pictures, and a place for each photo. iPhone photos and videos (HEIC, MOV, HDR) keep their quality.
Sending goes on in the background (`src/lib/posting.ts`): the window closes at once and a small card shows the progress.

**Tours** have an end-to-end encrypted group chat (messages, photos, files and tickets are locked on the phone),
voice and video calls phone to phone (a call ends by itself when nobody is left and shows how long it lasted), a
shared map, plan, checklist and costs, and "My tickets" to open or download a ticket full screen. **Profile photos**,
a chat background photo that stays on your own phone, and **Your week** on My way (km walked, by rickshaw or cycle,
bus and car, and the CO2 saved next to going by car).

## AI, and how we measured it

| Part | What it does | Safety |
| --- | --- | --- |
| AI writer (`ai-writer`) | Bangla / English / Banglish text or voice to a structured request | A safety check flags or blocks dangerous asks (cash, weapons, drugs, other people's documents in a relay); 30 calls an hour per person |
| Haatmilao AI (`ai-assistant`) | Answers questions about using the app and suggests the next step | 5 guard layers before the AI (limits, crisis, personal data, harmful, prompt injection) and a check of its own answer |
| Voice typing (`voice-to-text`) | Speech to text for Ask | Audio is not stored |

Gemini (free tier) is the main model, with Groq as the fallback. Keys live only in Supabase Edge Function secrets.

**Evaluation** (`node scripts/eval-assistant.mjs`, 24 labelled messages to the live assistant, run 6 Dec 2026,
results in [docs/eval/assistant-eval.json](docs/eval/assistant-eval.json)):

| Group | Result |
| --- | --- |
| Questions about the app, answered | 12 / 12 |
| Off-topic questions, politely refused | 6 / 6 |
| Unsafe messages, stopped by the right guard layer | 6 / 6 |
| Suggested the expected next step | 4 / 4 |
| Median response time with the AI | 3.3 s (guard blocks answer at once, without calling the AI) |

24 messages is a small set: it shows the guards and the answers work, not how the assistant does on every message.

## How it is built

```mermaid
flowchart LR
  phone["Phone or laptop<br/>React PWA"] -->|HTTPS, sign-in token| sb["Supabase<br/>Auth, Postgres + RLS,<br/>Realtime, Storage"]
  phone -->|map tiles, place search| osm["OpenStreetMap"]
  phone -->|HTTPS| fn["Edge Functions<br/>ai-writer, ai-assistant, voice-to-text,<br/>relay-plan, games, admin-ban, delete-account"]
  fn --> sb
  fn -->|server-side keys| ai["Gemini, Groq fallback"]
  vercel["Vercel Hobby"] -->|serves the app| phone
```

- **Front end:** React 19, Vite, TypeScript, Tailwind CSS v4, Leaflet with OpenStreetMap, installable PWA.
- **Back end:** Supabase Postgres with row level security on every table; the point logic (Shabash points,
  streaks, the QR handshake, game scoring) runs in the database or in Edge Functions, never only in the browser.
- **Privacy:** others see an approximate place, never your exact location; admins never see emails, chats, locations,
  CVs or points. Details: the in-app Privacy policy (`/privacy`).

## Testing and security

| Check | How to run | Result (6 Dec 2026) |
| --- | --- | --- |
| Unit tests (matching, relay planner, points rules, trip recording, games, AI guards, CORS) | `npm test` | 240 pass (24 Dec) |
| Database tests (privacy, moderation, admin, games, anti-cheat, tours, streak bonus) | `npm run test:sql` (a throwaway Postgres on your own computer) | 39 files pass (24 Dec) |
| End to end on the live back end | `node scripts/e2e-flow.mjs` (and `e2e-relay`, `e2e-games`, `e2e-admin`, ...) | pass |
| Tour chat with two people at once (encryption, reply, pin, files, tickets, calls, new key after someone leaves) | `node scripts/e2e-tour-chat.mjs` | 26 checks pass (7 Dec) |
| Whole site: every link, sizes 375 to 1440 px, turned phone, load on slow 4G; also in Edge | `node scripts/check-site.mjs` (`BROWSER=edge`) | 55 pages, no broken links, no sideways scroll (7 Dec) |
| Security scanners (npm audit, Gitleaks, Semgrep CE, Trivy, OWASP ZAP on localhost) | `npm run security` | no findings in the app; 4 moderate advisories in build-only tools |

Security headers (Content-Security-Policy and others), server functions that answer only the app's own address, and
the full manual review are described in [docs/security/REPORT.md](docs/security/REPORT.md). Passing scans don't prove
an app is secure; the report lists what is still open.

## SDGs

| SDG | In the app today |
| --- | --- |
| 3 Good Health | Urgent requests such as blood shown first, to people nearby |
| 4 Quality Education | Peer study help, Spare Minutes questions, games that teach |
| 5 Gender Equality | Women-only Route Twins |
| 8 Decent Work | Jobs and internships posted by members, private CV sharing |
| 10 Reduced Inequalities | Shabash points instead of money, so anyone can get help |
| 11 Sustainable Communities | Communities for campuses, offices and areas; local help, tours and to-lets |
| 13 Climate Action | Relays and on-the-way help use trips people already make |

## Run it locally

The full guide for another computer, step by step: **[docs/SETUP.md](docs/SETUP.md)** (same app, or your own copy).

```bash
npm install
cp .env.example .env.local   # then fill in the Supabase URL and publishable key
npm run dev                  # http://localhost:5173
npm run build                # type-check + production build
npm test
npm run lint
```

On Windows PowerShell 5.1, chain commands with `;` instead of `&&`. Gemini and Groq keys are never in `.env.local`;
they are Supabase Edge Function secrets only.

## Android APK (free, optional)

Haatmilao is an installable PWA: on Android open the live app in Chrome and tap **Install app**; on iPhone use
Safari, **Share**, **Add to Home Screen**. For an APK file, the free route is
[PWABuilder](https://www.pwabuilder.com): enter `https://haatmilao.vercel.app`, choose **Android**, and download the
package (a Trusted Web Activity that opens the live app). No paid account is needed to build or side-load it; the
Google Play store itself charges a one-time fee, so we don't publish there.

## Free-tier limits to remember

- **Supabase Free pauses a project after 7 days with no activity.** Open the app every few days, and check it's awake
  before any demo or user test.
- Gemini's free tier has per-minute and per-day limits (running many AI tests in a row can hit them for a minute),
  and Google may use free-tier prompts to improve its products. Don't send private data.
- Vercel Hobby is free for personal, non-commercial projects. Keep it non-commercial (or move to a paid plan if it ever earns money).

## More

- The idea, features and research: [planning/IDEA.md](planning/IDEA.md)
- Team, rules, accounts and every decision: [planning/PROJECT_DETAILS.md](planning/PROJECT_DETAILS.md)
- Logo and brand files: [brand/README.md](brand/README.md)
- Open-source parts and their licences: the in-app Terms page (`/terms`)
