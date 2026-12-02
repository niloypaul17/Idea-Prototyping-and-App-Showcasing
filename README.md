# Pashe

**Someone's always pashe** (Bangla পাশে, "beside you").

Pashe is a location-based peer help network for any campus or community. Every request has a need, a place and a time. Pashe matches it to people who are near that place now, or already heading there, and help is paid in time credits, never money.
It covers study help and skill swaps, campus errands, shared rides, tours, meetups (adda), work and small-business help, job referrals, urgent blood requests and lost & found.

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
