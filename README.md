# Haatmilao

**Every help starts with a Haatmilao** (Bangla হাত মেলাও, "shake hands").

Haatmilao is a location-based peer help network that rides along your day. It turns trips people already make, and minutes they already waste waiting, into help for others:

- **Relay Chain:** things travel across a campus or city, handed from person to person along routes they already take.
- **Spare Minutes:** 15 minutes at a bus stop become a live answer, a quick lesson or one relay hop.
- **Route Twins:** people on the same daily path walk, ride and study together.
- **On-the-way matching:** requests reach helpers who are nearby or already heading there.
- **QR Handshake:** every in-person help is confirmed face to face. Help is paid in time credits, never money.

It also covers study and skill swaps, rides, tours, meetups (adda), work and small-business help, job referrals, urgent blood requests, share & borrow, and lost & found.

Built for **JARVIS 5.0** (AIUB Computer Club, Track 3: Peer Skill-Swap & Micro-Help Hub) and **ICRPSET 2026** Project Showcasing (IEEE RU Student Branch).
**100% free stack:** free tiers only, no credit card anywhere.

- The idea, features and SDGs: [planning/IDEA.md](planning/IDEA.md)
- Team, competition rules, accounts and decisions: [planning/PROJECT_DETAILS.md](planning/PROJECT_DETAILS.md)
- Day-by-day plan: [planning/ROADMAP.md](planning/ROADMAP.md)

## Stack

React 19 + Vite + TypeScript + Tailwind CSS v4 · Supabase (Auth, Postgres + RLS, Realtime, Storage, Edge Functions) · Gemini (Groq fallback) · OpenStreetMap + Leaflet · Vercel Hobby

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in the Supabase URL and publishable key
npm run dev        # http://localhost:5173
npm run build      # type-check + production build
npm run lint
npx supabase --version   # Supabase CLI is a dev dependency, no global install needed
```

Gemini and Groq keys are never in `.env.local`. They are Supabase Edge Function secrets only.

## Free-tier limits to remember

- **Supabase Free pauses a project after 7 days with no activity.** Open the app or dashboard every few days, and check it's awake the morning of the demo.
- Supabase Free allows 2 active projects. Use one for this app.
- Gemini's free tier has per-minute and per-day request limits, and Google may use free-tier prompts to improve its products. Don't send private data.
- Vercel Hobby is free for personal, non-commercial projects. A competition prototype fits.

## Team

Niloy Paul (23-51773-2) · Arnob Sarker Supta (23-52080-2, ICRPSET)
