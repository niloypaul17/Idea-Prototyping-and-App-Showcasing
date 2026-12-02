# Project Details

The single source of truth for this project. Update it whenever a decision is made.
Last updated: 2026-12-03 (Day 2)

## Project

| Field                                   | Value                                                                                                                                                                        |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name                                    | **Sathi** (working name; Bangla for "companion")                                                                                                                             |
| One-line pitch                          | Peer help network for any campus or community: matches each request to people nearby or already heading there, paid in time credits, not money                               |
| Problem                                 | Help is scattered (Facebook groups, Messenger), not matched by place and time, often paid, and unsafe with strangers                                                         |
| Solution                                | One matching engine for all help (study, campus, ride, tour, adda, work/business, jobs, urgent/blood, lost & found) with on-the-way matching, time credits and a trust layer |
| Core demo flow (the ONE flow to polish) | Type/speak a request → AI fills the card → posted on Radar → nearby/on-the-way helper accepts → chat → done → credits move + rating → impact updates                         |
| Main features                           | AI request writer, Radar map, time-credit wallet, trust & safety, SOS + trip share, live spot status, chat, impact dashboard, badges, PWA + Bangla/English                   |
| AI component                            | AI request writer: category, tags, urgency, credit estimate, safety flag, study hint (Gemini flash, Groq fallback, via Supabase Edge Function)                               |
| SDG goals                               | 3, 4, 5, 8, 10, 11, 13                                                                                                                                                       |
| Logo                                    | _TBD (make with `/logo-design:logo-design` once the name is known)_                                                                                                          |
| Design direction                        | _TBD (5 lines, see [DESIGN_GUIDE.md](DESIGN_GUIDE.md))_                                                                                                                      |

## Competitions

|                 | JARVIS 5.0 (AIUB Computer Club)                                                        | ICRPSET 2026 (Rajshahi University)                                                  |
| --------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Segment         | Idea Prototyping & App Showcasing, Track 3: Peer Skill-Swap & Micro-Help Hub           | Project Showcasing (Software), IEEE RU Student Branch                               |
| Category        | Senior (Student ID 24-XXXXX-3 or older)                                                | —                                                                                   |
| Team            | Solo (Niloy Paul, 23-51773-2), active AIUB CC member                                   | 2 members (allowed 2–4); fee BDT 255 IEEE / 305 non-IEEE per person                 |
| Deadline / date | Submit by **11:59 PM, 8 Dec 2026** (one form, no later updates)                        | Event 8–9 Dec 2026                                                                  |
| Judges want     | Mobile UI/UX 30, Functionality 30, Problem & innovation 20, Pitch & Q&A 20             | Technical depth, clear problem, measured results, SDG impact                        |
| Must have       | Real working logic, 375–414px with no horizontal scroll, original code you can explain | Working AI + evaluation with numbers (accuracy/relevance, response time, user test) |

Full brief and verified rules: [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md). Full idea: [IDEA.md](IDEA.md).

**Dates:** the user has confirmed the schedule is handled; no clash check needed.

## Submission checklist (JARVIS)

- [ ] Demo video, 40s–2min
- [ ] Public GitHub repo: https://github.com/niloypaul17/Idea-Prototyping-and-App-Showcasing
- [ ] Live URL (Vercel) and/or APK
- [ ] One Google Drive folder set to "Anyone with the link can view", holding all of the above
- [ ] Form filled once, before 11:59 PM 8 Dec. Aim to submit by the afternoon of 8 Dec.

## Live demo kit

- [ ] Phone with the app installed as a PWA (or opened in the browser), tested on mobile data
- [ ] Laptop, chargers, adapters, **mobile hotspot**
- [ ] Demo accounts logged in, seed data loaded
- [ ] Supabase project awake (free projects pause after 7 days idle)

## Stack (all free)

React 19 + Vite 8 + TypeScript 7 + Tailwind CSS v4 · Supabase Free (Auth, Postgres + RLS, Realtime, Storage, Edge Functions) · Gemini API free tier (Groq fallback) · Vercel Hobby · vite-plugin-pwa (to add) · optional APK via PWABuilder (free, no Android Studio)

## Accounts and keys

| Service                                                 | Status                                                   | Where the key lives                                             |
| ------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------- |
| GitHub (Arnob-HRes, collaborator on niloypaul17's repo) | Done                                                     | —                                                               |
| Supabase Free                                           | Done                                                     | URL + publishable key in `.env.local` (connection tested 2 Dec) |
| Google AI Studio (Gemini)                               | Done (secret `GEMINI_API_KEY` saved; key not tested yet) | Supabase Edge Function secret only                              |
| Groq (optional)                                         | To do                                                    | Supabase Edge Function secret only                              |
| Vercel Hobby                                            | To do                                                    | Env vars in the Vercel dashboard                                |

Never paste keys into chat or commit them.

## Decisions log

| Date       | Decision                                                                                                                                      | Why                                                                                             |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 2026-12-02 | Commit and push as Arnob-HRes                                                                                                                 | User's own account; added as collaborator                                                       |
| 2026-12-02 | TypeScript + Tailwind v4 + oxlint                                                                                                             | Matches the brief; fast and free                                                                |
| 2026-12-02 | Supabase CLI as a dev dependency (`npx supabase`)                                                                                             | Global npm install is not supported by Supabase                                                 |
| 2026-12-02 | Build to the unslop rules from the start, then run `/unslop` on each finished screen                                                          | Judges penalise generic AI-looking UI; UI/UX is 30 points                                       |
| 2026-12-03 | No Firebase: Supabase + Vercel instead                                                                                                        | Firebase free plan can't run server functions or (for new projects) file storage without a card |
| 2026-12-03 | No Android Studio; PWA on Vercel, optional APK via PWABuilder                                                                                 | Live URL is enough for JARVIS; Android Studio is a ~10 GB setup with no scoring benefit         |
| 2026-12-03 | Live URL will be `<name>.vercel.app` (free), no custom .com                                                                                   | A .com costs ~$10–15/year and needs a card                                                      |
| 2026-12-03 | Idea chosen: Sathi (Idea 1), declared under JARVIS Track 3                                                                                    | Covers both preferred tracks (campus flow + micro-help); on-the-way matching is the innovation  |
| 2026-12-03 | Not tied to one campus: circles for any campus, office or community; help beyond campus (ride, tour, adda, work/business, jobs, urgent/blood) | User asked for any campus and life outside campus; same engine, so extra categories cost little |
| 2026-12-03 | Time credits only, no money in the app; OpenStreetMap + Leaflet for maps; SOS via share sheet + 999 call                                      | Keeps the project 100% free (no payment gateway, Google Maps billing or SMS)                    |
