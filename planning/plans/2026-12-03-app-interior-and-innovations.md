# Plan: premium app interior, the 3 innovations, AI assistant, opportunities (3–8 Dec 2026)

User request (3 Dec, night): Mac-like liquid-glass interior with light/dark/system themes, animated logo in
the app, Relay Chain + Spare Minutes + Route Twins, an AI assistant limited to Haatmilao (Gemini, 5 filters),
internships + jobs (apply by attaching a CV that goes to the poster), to-let rooms, history tab, weekly
streak bonus credits, delete account, stay logged in. Everything free, safe, no copyright problems.

## Calls made (user said "start working now"; corrections welcome)

- Applying is free. Apply = attach a PDF CV + short note; it goes to a private storage bucket only the
  poster can read. No credits are charged for applying.
- Demo listings (jobs, internships, rooms) are marked **Demo** and use made-up organisations, so nothing
  imitates a real company or copies another site's listing. Real listings later (members post them, or a
  free API with link-back such as Remotive/Arbeitnow, or Jooble once a key is granted).
- AI assistant guardrails, 5 layers: (1) rate limit + length cap, (2) block harmful / personal-data input,
  (3) topic gate: Haatmilao only, polite refusal otherwise, (4) actions only from a fixed allow-list and the
  user confirms each, (5) output check (no off-topic text, no links outside the app, JSON schema).
  Refusal accuracy on an off-topic test set becomes an ICRPSET number.
- Streak bonus: a week with help on 5+ different days earns +2 credits once per week; each helping day
  after the 3rd in a row earns +1 (max 1 per day). Logged in the ledger as kind 'bonus'. Kept small so
  credits keep meaning "time given".
- Stay logged in: Supabase already keeps the session in localStorage until sign-out; verify only.
- Delete account: Edge Function with the service role deletes the auth user (profile and data cascade);
  the user types DELETE to confirm.
- Themes: light / dark / system, stored in localStorage `hm-theme`, set before first paint (no flash),
  colours swap through CSS variables, short cross-fade when switching.

## Phases (deploy after each; commit as Arnob-HRes; safe commands only)

1. **Look**: theme system (tokens, glass, map tiles, picker in Me), animated logo in the app header,
   stay-logged-in check.
2. **Relay Chain**: `relay_chains` + `relay_hops`; planner (time-aware search over saved trips, up to 3
   hops) in SQL with a TS twin tested by `node --test`; QR handover per hop; status on the post page.
3. **Spare Minutes**: "I have N minutes" button → quick tasks that fit time + place (open asks nearby,
   live place questions, relay hops); place answers that fade.
4. **Route Twins**: people whose daily trips match yours (start/end within 600 m, leave within 20 min);
   women-only option; intro request.
5. **AI assistant**: floating "Ask AI" button + sheet; Edge Function `ai-assistant` with the 5 layers;
   test set + script for refusal/answer accuracy.
6. **Opportunities**: Jobs / Internships / To-let tab with filters (type, field, place, paid/unpaid,
   remote); apply with CV; poster sees applicants; ring cover-flow for featured items.
7. **History, streaks, delete account**.
8. Docs: STATUS, ROADMAP, DESIGN_GUIDE, PROJECT_DETAILS decisions, TOMORROWS_PROMPT.
