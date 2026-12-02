# JARVIS Project

Mobile-first web app for **JARVIS 5.0 (Track 3: Peer Skill-Swap & Micro-Help Hub)** and **ICRPSET 2026**.
**100% free stack**: free tiers only, no credit card anywhere. The full brief is in [planning/PROJECT_CONTEXT.md](planning/PROJECT_CONTEXT.md).

## Stack
React 19 + Vite + TypeScript + Tailwind CSS v4 · Supabase (Auth, Postgres + RLS, Realtime, Storage, Edge Functions) · Gemini (Groq fallback) · Vercel Hobby

## Run locally
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build
npm run lint
npx supabase --version   # Supabase CLI is a dev dependency, no global install needed
```

## Setup checklist

### Tools (local)
- [x] Node.js LTS, npm
- [x] Git, configured as Arnob-HRes
- [x] Supabase CLI (project dev dependency: `npx supabase`)
- [x] VS Code extensions: ESLint, Prettier, Tailwind CSS IntelliSense, ES7+ React snippets, GitLens, Error Lens

### Free accounts (no card)
- [x] GitHub: repo `Idea-Prototyping-and-App-Showcasing`
- [ ] Supabase (Free plan): copy **Project URL** + **anon public key** into `.env.local`
- [ ] Vercel (Hobby plan, sign in with GitHub)
- [ ] Google AI Studio: free **Gemini API key**. It is stored only as a Supabase secret, never in `.env.local`.
- [ ] Groq (optional fallback): free **API key**, also a Supabase secret only

### Environment
- [x] `.env.local` created from `.env.example` (git-ignored)
- [ ] Real Supabase values pasted into `.env.local`

## Free-tier limits to remember
- **Supabase Free pauses a project after 7 days with no activity.** Open the app or dashboard every few days, and check it is awake the morning of the demo.
- Supabase Free allows 2 active projects. Use one for this app.
- Gemini free tier has per-minute and per-day request limits, and Google may use free-tier prompts to improve its products. Don't send private data.
- Vercel Hobby is free for personal, non-commercial projects. A competition prototype fits.

## Rule
If any service asks for a credit card or a paid plan, stop and use a free alternative.
