# Project Context (original brief, archived)

> Kept word for word so nothing from the original brief is lost. The current, up-to-date details are in [PROJECT_DETAILS.md](PROJECT_DETAILS.md) and the idea in [IDEA.md](IDEA.md). Where they differ, those files win. Phase 1 below is finished.

The original brief, kept for reference. The "Verified rules" section at the end was checked against the official JARVIS page on 2026-12-02.

---

STRICT RULE: Everything must stay 100% FREE. Use only free, open-source tools, libraries and free tiers. No credit card, no paid plans, no paid APIs, no paid UI kits, no trials that auto-charge. Design everything to stay within free-tier limits. If any step or feature would need payment, STOP, tell me, and suggest a free alternative.

================ REFERENCE LINKS (read before building) ================
- JARVIS 5.0 rules (official): https://jarvis.aiubcc.org/idea-prototyping-and-app-showcasing-jarvis-5-0/
- ICRPSET 2026 post (Facebook): https://www.facebook.com/share/1HBrCiymFu/
  (If you cannot open Facebook, use the ICRPSET details below and tell me.)
- Supabase pricing: https://supabase.com/pricing  | docs: https://supabase.com/docs
- Vercel pricing: https://vercel.com/pricing
- Gemini API docs: https://ai.google.dev/gemini-api/docs  | limits: https://ai.google.dev/gemini-api/docs/rate-limits
- Groq docs: https://console.groq.com/docs
- Vite: https://vite.dev/guide/  | Tailwind: https://tailwindcss.com/docs
- Capacitor (optional APK): https://capacitorjs.com/docs

================ COMPETITION CONTEXT (build to win both) ================
1) JARVIS 5.0 – Idea Prototyping & App Showcasing (AIUB Computer Club)
- Track 3: Peer Skill-Swap & Micro-Help Hub (academic help, project partners, campus resource exchange)
- Category: Senior. Solo or duo. Platform: mobile-first web app.
- MUST: working prototype with real logic (no static UI/mockups/fake flows).
- MUST: shown at 375–414px or on a real phone; horizontal scrolling and broken layouts are PENALIZED.
- No cloned repos, unmodified templates or tutorial projects; substantial custom work required.
- AI coding assistants allowed, but I must explain all code in Q&A, so keep code clean, simple and commented where useful.
- Submission by 11:59 PM, 8 Dec 2026, one form, no later updates: demo video (40s–2min), public GitHub repo, live URL or APK, all in one public Google Drive folder.
- Judging (100): Mobile UI/UX & responsiveness 30, Functionality & technical execution 30, Problem relevance & innovation 20, Pitch & Q&A 20.
- Live: 5 min (3 min demo + pitch, 2 min Q&A with code inspection). The app must launch instantly and work on mobile data.

2) ICRPSET 2026 – Project Showcasing (Software), Rajshahi University, 8–9 Dec 2026
- An engineering/research event: judges value technical depth, a clear problem, and measurable results.
- Needs a real working AI component plus a simple evaluation with numbers (accuracy/relevance on a small test set, response time, user test).
- SDG impact must be clearly explained.

Build priorities: polish ONE core flow perfectly; strong mobile design; visible working AI; small evaluation script with metrics; an About/Impact page (problem, solution, SDGs); a README written like a short project report.

================ FREE STACK ================
- React + Vite + TypeScript + Tailwind CSS, as a PWA (vite-plugin-pwa)
- Supabase free plan: Auth (email/password + Google), Postgres with Row Level Security, Realtime, Storage
- Supabase Edge Functions for all server-side and AI logic
- AI: Gemini API free tier (flash model, supports images); Groq free tier as text-only fallback
- Hosting: Vercel Hobby (auto-deploy from GitHub). Public GitHub repo.
- Optional later: Capacitor + Android Studio for an APK

================ PHASE 1: PREPARE VS CODE (do this NOW) ================
1. Check and report versions: Node.js LTS, npm, Git, Supabase CLI. Give exact free install steps for anything missing.
2. Configure Git if needed (ask me for name and email).
3. Install the Supabase CLI globally if missing.
4. List free VS Code extensions to install: ESLint, Prettier, Tailwind CSS IntelliSense, ES7+ React snippets, GitLens, Error Lens.
5. Create the folder "jarvis-project" with .gitignore (node_modules, dist, .env, .env.local, .vercel, supabase/.temp), .env.example (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY), .vscode/settings.json (format on save, Prettier), a README with a setup checklist, and git init with a first commit.
6. Give me a checklist of FREE accounts (no card) and what to copy: GitHub, Supabase (URL + anon key), Vercel (GitHub login), Google AI Studio (Gemini key), Groq (optional key).
7. Save this whole prompt as PROJECT_CONTEXT.md in the folder for later reference.
8. End with a summary and say "Ready for the project details." Then STOP. Do NOT create app code yet.

================ PHASE 2: BUILD (only after I send project details) ================
I will send: project name, description, core demo flow, main features, SDG goals.
Then:
1. Mobile-first at 375–414px, NO horizontal scroll, bottom navigation bar.
2. Supabase URL + anon key in .env (VITE_). GEMINI_API_KEY / GROQ_API_KEY ONLY as Edge Function secrets, never in client code.
3. SQL migrations in /supabase/migrations with tables, indexes and strict RLS.
4. One AI Edge Function: Gemini first, Groq fallback on error or rate limit, friendly error message, per-user rate limit + caching to stay free.
5. Compress images before upload.
6. Structure: src/components, src/pages, src/hooks, src/lib/supabase.ts, src/lib/ai.ts, src/types.
7. Pages: landing, login/signup, protected routes, dashboard, profile, About/Impact.
8. Consistent design system; loading/empty/error states.
9. Seed script with realistic demo data.
10. Evaluation script that outputs AI metrics for ICRPSET.
11. README: problem, solution, features, architecture, AI method, evaluation, SDGs, setup, env vars, live URL, screenshots.
12. Clean git commits; guide me to push to GitHub and deploy on Vercel.
Work step by step, run the build after each step, fix errors, and tell me what to do manually. Ask me if anything is unclear.

---

## Verified rules (official JARVIS page, read 2026-12-02)

Matches the brief above: judging 30/30/20/20, deadline 11:59 PM 8 Dec 2026, demo video 40s–2min, 375–414px or a real phone, 5 min live (3 demo + 2 Q&A), no unmodified templates or cloned repos, AI assistants allowed if you can explain the code.

Extra details not in the brief:
- Team: solo or duo, max 2. Both members must be in the same category; a mixed team competes as Senior. Senior = Student IDs 24-XXXXX-3 and older.
- Only active AIUB Computer Club members are eligible. One project per person or duo.
- Registration and submission are one form. No partial registrations and no later updates.
- Drive folder must be set to "Anyone with the link can view".
- The form also asks for the source repo (a ZIP is allowed) and a live URL, APK or step-by-step run instructions.
- Bring your own phone, laptop, chargers, adapters and a **mobile hotspot**. Localhost is allowed only if it launches immediately.
- Organizers may change the rules without notice: re-check the page before submitting.
