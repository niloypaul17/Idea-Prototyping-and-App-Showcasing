# Project Details

The single source of truth for this project. Update it whenever a decision is made.
Last updated: 2026-12-02 (Day 1)

## Project

| Field                                   | Value                                                               |
| --------------------------------------- | ------------------------------------------------------------------- |
| Name                                    | _TBD (user will send)_                                              |
| One-line pitch                          | _TBD_                                                               |
| Problem                                 | _TBD_                                                               |
| Solution                                | _TBD_                                                               |
| Core demo flow (the ONE flow to polish) | _TBD_                                                               |
| Main features                           | _TBD_                                                               |
| AI component                            | _TBD (Gemini flash, Groq fallback, via Supabase Edge Function)_     |
| SDG goals                               | _TBD_                                                               |
| Logo                                    | _TBD (make with `/logo-design:logo-design` once the name is known)_ |
| Design direction                        | _TBD (5 lines, see [DESIGN_GUIDE.md](DESIGN_GUIDE.md))_             |

## Competitions

|                 | JARVIS 5.0 (AIUB Computer Club)                                                        | ICRPSET 2026 (Rajshahi University)                                                  |
| --------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Segment         | Idea Prototyping & App Showcasing, Track 3: Peer Skill-Swap & Micro-Help Hub           | Project Showcasing (Software)                                                       |
| Category        | Senior (Student ID 24-XXXXX-3 or older)                                                | —                                                                                   |
| Team            | Solo or duo, max 2, both active AIUB CC members                                        | —                                                                                   |
| Deadline / date | Submit by **11:59 PM, 8 Dec 2026** (one form, no later updates)                        | Event 8–9 Dec 2026                                                                  |
| Judges want     | Mobile UI/UX 30, Functionality 30, Problem & innovation 20, Pitch & Q&A 20             | Technical depth, clear problem, measured results, SDG impact                        |
| Must have       | Real working logic, 375–414px with no horizontal scroll, original code you can explain | Working AI + evaluation with numbers (accuracy/relevance, response time, user test) |

Full brief and verified rules: [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

**Open question:** the JARVIS live-presentation date is not on the rules page. Check that it doesn't clash with ICRPSET on 8–9 Dec.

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

| Date       | Decision                                                                             | Why                                                       |
| ---------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| 2026-12-02 | Commit and push as Arnob-HRes                                                        | User's own account; added as collaborator                 |
| 2026-12-02 | TypeScript + Tailwind v4 + oxlint                                                    | Matches the brief; fast and free                          |
| 2026-12-02 | Supabase CLI as a dev dependency (`npx supabase`)                                    | Global npm install is not supported by Supabase           |
| 2026-12-02 | Build to the unslop rules from the start, then run `/unslop` on each finished screen | Judges penalise generic AI-looking UI; UI/UX is 30 points |
| 2026-12-03 | No Firebase: Supabase + Vercel instead | Firebase free plan can't run server functions or (for new projects) file storage without a card |
| 2026-12-03 | No Android Studio; PWA on Vercel, optional APK via PWABuilder | Live URL is enough for JARVIS; Android Studio is a ~10 GB setup with no scoring benefit |
| 2026-12-03 | Live URL will be `<name>.vercel.app` (free), no custom .com | A .com costs ~$10–15/year and needs a card |
