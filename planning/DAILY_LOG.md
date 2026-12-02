# Daily Log

One entry per working day, newest first. Written when the user says "stop for the day".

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
