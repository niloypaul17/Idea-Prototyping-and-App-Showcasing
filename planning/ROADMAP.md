# Roadmap (2 Dec → 8 Dec 2026)

Six days. Polish ONE core flow instead of building many half-done features.
Tick items as they are done. Move unfinished items to the next day.

## Day 1: Tue 2 Dec (Setup) ✔

- [x] Git identity Arnob-HRes, collaborator access, first push
- [x] Node.js LTS, VS Code extensions, Supabase CLI, TypeScript, Prettier
- [x] React + Vite + TS + Tailwind starter, builds clean
- [x] Brief saved, rules verified, planning folder created

## Day 2: Wed 3 Dec (Idea, design, data)

- [x] User sends project details → fill [PROJECT_DETAILS.md](PROJECT_DETAILS.md) (idea in [IDEA.md](IDEA.md))
- [ ] Write the 5-line design direction ([DESIGN_GUIDE.md](DESIGN_GUIDE.md))
- [x] Name chosen: **Haatmilao** (idea: help network + Relay Chain, Spare Minutes, Route Twins, QR Handshake)
- [ ] Logo with `/logo-design:logo-design` → SVG, favicon, PWA icons
- [x] User: Supabase project + keys in `.env.local`, Gemini key
- [ ] Database schema, SQL migrations, strict RLS, indexes
- [ ] Auth: email/password (+ Google), protected routes

## Day 3: Thu 4 Dec (Core flow)

- [ ] Mobile shell: bottom navigation, pages, design tokens
- [ ] Core demo flow working end to end with real data
- [ ] Loading, empty and error states for that flow
- [ ] Image compression before upload (if the flow uses images)

## Day 4: Fri 5 Dec (AI)

- [ ] One Edge Function: Gemini first, Groq fallback, friendly errors
- [ ] Per-user rate limit + response cache to stay inside free limits
- [ ] `src/lib/ai.ts` client wrapper, AI result shown in the core flow

## Day 5: Sat 6 Dec (Complete and polish)

- [ ] Realtime where it helps the demo
- [ ] Dashboard, profile, About/Impact page (problem, solution, SDGs)
- [ ] Seed script with realistic demo data
- [ ] PWA (vite-plugin-pwa), app icon
- [ ] `/unslop` pass on every screen; check at 375px and 414px

## Day 6: Sun 7 Dec (Prove it and ship)

- [ ] Evaluation script → AI metrics (accuracy/relevance, response time) for ICRPSET
- [ ] Small user test (3–5 people), record the numbers
- [ ] README as a short project report with screenshots
- [ ] Deploy on Vercel, test on a real phone over mobile data

## Day 7: Mon 8 Dec (Submit)

- [ ] Record the demo video (40s–2min)
- [ ] Google Drive folder ("Anyone with the link can view")
- [ ] Submit the form, aiming for the afternoon, well before 11:59 PM
- [ ] Rehearse the 3-min pitch + 2-min Q&A; be able to explain every file
