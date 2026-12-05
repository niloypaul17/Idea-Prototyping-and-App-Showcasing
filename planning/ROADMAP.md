# Roadmap (2 Dec → 8 Dec 2026)

Six days. Polish ONE core flow instead of building many half-done features.

> **3 Dec:** we are ahead. Days 2–5 core work is done (backend + all screens, tested end to end). Dates are only a guide now: tiers set the order (user, 3 Dec).
> Tick items as they are done. Move unfinished items to the next day.

## Day 1: Tue 2 Dec (Setup) ✔

- [x] Git identity Arnob-HRes, collaborator access, first push
- [x] Node.js LTS, VS Code extensions, Supabase CLI, TypeScript, Prettier
- [x] React + Vite + TS + Tailwind starter, builds clean
- [x] Brief saved, rules verified, planning folder created

## Day 2: Wed 3 Dec (Idea, design, data)

- [x] User sends project details → fill [PROJECT_DETAILS.md](PROJECT_DETAILS.md) (idea in [IDEA.md](IDEA.md))
- [x] Write the 5-line design direction ([DESIGN_GUIDE.md](DESIGN_GUIDE.md))
- [x] Name chosen: **Haatmilao** (idea: help network + Relay Chain, Spare Minutes, Route Twins, QR Handshake)
- [x] Logo with `/logo-design:logo-design` → SVG, favicon, PWA icons (A · Linked codes, full kit in `brand/`)
- [x] User: Supabase project + keys in `.env.local`, Gemini key
- [x] Database schema, SQL migrations, strict RLS, indexes
- [x] Auth: email/password (+ Google), protected routes
- [x] Welcome page redesign: moving tilt backdrop, logo build-up (first visit), 3D feature ring (9 cards, swipe, auto-turn)
- [x] Liquid glass theme + Mac-style buttons across the app (floating glass tab bar / sidebar)

## Day 3: Thu 4 Dec (Core flow)

- [x] Mobile shell: bottom navigation, pages, design tokens
- [x] Core demo flow working end to end with real data
- [x] Loading, empty and error states for that flow
- [x] Image compression before upload (if the flow uses images)

## Day 4: Fri 5 Dec (AI)

- [x] One Edge Function: Gemini first, Groq fallback, friendly errors
- [x] Per-user rate limit + response cache to stay inside free limits
- [x] `src/lib/ai.ts` client wrapper, AI result shown in the core flow

## Day 5: Sat 6 Dec (Complete and polish)

- [x] Realtime where it helps the demo
- [x] Dashboard, profile, About/Impact page (problem, solution, SDGs)
- [x] Seed script with realistic demo data
- [x] PWA (vite-plugin-pwa), app icon
- [x] Polish (4 Dec): liquid theme lens on welcome, icon-ring sign in / sign up, concentric corners, trimmed phone Home, AI panel during the wave
- [x] Smoother (4 Dec): welcome and sign-in measured and lightened (phone-speed fps: welcome 3 -> 21, sign-in 8 -> 37); app screens 27-57 fps
- [x] Fix (4 Dec): after coming back from sign in, the lens did not change the logo (the logo stayed raised above it after landing)
- [x] Logo loop: resumes on the welcome page after coming back; the sign-in ring's middle logo animates too
- [x] Fix (4 Dec): second Sign in / Sign up after coming back did nothing (the arrival used up the fold's page-change call); 3 round trips checked
- [x] Fix (4 Dec, 3rd round): smaller oval lens; Back plays the sign-in transition backwards; lens copy's cards no longer leak through
- [x] Fix (4 Dec, 2nd round): PC lens no longer a "camera lens" (reduce-motion froze it), ring turns, fold plays, logo flies into the ring, phone taps on Sign in / up not blocked, email sheet ✕ works and the ring no longer covers it
- [x] Fix (4 Dec, owner feedback): lens is now a soft liquid blob with a thin clear-glass rim; sign in / up transition is a fold (cards → tiles on a spinning ring) then a glide onto the sign-in ring
- [x] `/unslop` pass on every screen (polish pass 6 Dec: 3 small fixes, no heavy slop left); check at 375px and 414px (first check done 3 Dec: no sideways scroll, screenshots in `docs/screenshots/`; full pass after the innovations)
- [x] Works on every device and browser: phone design kept at 375–414 px, side nav + list/map split on tablets and laptops (3 Dec)
- [x] App reloads itself into new versions after a deploy (3 Dec)
- [x] Minigames (5 Dec): six daily games, game streak (wins only), points, badges, weekly circle leaderboard, +1 credit per 7 game days; eye-catching Games card on Home; glowing Active now with a glowing dot
- [x] Welcome blob (lens) removed; Nearby map smaller with rounded corners; spinning SDG wheel on About (5 Dec)
- [x] Games screens: /unslop pass, all six games played through the real screens on the live site (5 Dec)
- [x] Minigames code review: 4 important issues fixed (5 Dec)
- [x] Owner picked: design ideas 1–7, bottom bar C, anti-cheat 1/2/4/5 (6 Dec)
- [x] Phone layout pass: ideas 1–7 + Instagram/Facebook-style bottom bar, Quick scan in Ask, Home tiles (6 Dec)
- [x] Privacy policy + Terms and conditions pages; no pills, no purple, star icon (6 Dec)
- [x] Games anti-cheat 1, 2, 4, 5 with unit, SQL and e2e tests (6 Dec)
- [x] Free security scanners (`npm run security`) + `docs/security/REPORT.md` (6 Dec)
- [x] Security headers + CORS fixes applied and checked live (6 Dec)
- [x] ZAP scan on localhost (7 Dec; re-run once after restarting the preview to confirm the header fix)
- [x] New main logo (B v2) + original AI icon everywhere; floating bars with a shrinking bottom bar; ring back on phone Home; no sidebar repeats on laptop Home (6 Dec)

## Next: the innovations (Tier 2, in this order)

- [x] **Relay Chain**: split a long delivery into hops by people already travelling; QR handover at each hop; live status (3 Dec, e2e passes)
- [x] **Helping streak** with daily (+1) and weekly (+2) bonus credits, first thing on Nearby (3 Dec)
- [x] **Haatmilao AI** assistant: 5 safety layers, eval 24/24; glass wave burst + slim glass bar + voice typing (3 Dec)
- [x] **Opportunities**: jobs, internships, to-let, demo listings, free apply with private PDF CV, poster view (3 Dec, e2e passes)
- [x] **History tab**: my asks, helps, relays, applications (3 Dec)
- [x] **Delete my account** (type DELETE; Edge Function with the server key; e2e on a throwaway account) (3 Dec)
- [x] **Spare Minutes** (3 Dec, e2e passes): “I have 10 free minutes at the library” → quick asks nearby
- [x] **Route Twins** (3 Dec, e2e passes): people with the same daily route (repeat_daily trips) find each other; women-only option
- [x] **Home dashboard** as the first screen; map moved to /nearby (3 Dec)
- [x] **Haatmilao AI redesign**: water-wave opening, app bounce, floating short panel, clear voice errors (3 Dec)
- [x] **Home ring + layout fix; AI voice via Gemini (Bangla/English/Banglish), typing replies, sound-wave opening** (3 Dec)
- [x] **Tours** (plan a trip with friends; +2 tour credits for a completed tour) + calmer Home (4 quick actions) + water-drop AI opening + sign-out/delete logo animation + clearer glass (3 Dec)
- [x] **Mac-like dark mode** (blue buttons, green selected state), **Profile** (was Me) + new **Settings** tab (your information, appearance, account, sign out, delete), **streak history** on Credits, thinner ordered sidebar, clearer glass, stronger light-mode background, smaller Home ring (3 Dec, late)
- [x] **Active now** (/active: helps, relay legs, tours going on) + **Quick scan** (/scan: requests near you from any circle that shares them; opt-in, urgent by default; migration + SQL test) on Home, phone top bar and sidebar; sidebar shows them only off Home with a slide-open animation; own icons drawn from the logo (3 Dec, late)
- [x] Home bottom as matching frosted panels (In progress / Nearby now) (3 Dec, late)
- [x] **Admin panels** (4 Dec): report and block for everyone, circle admin (reports, members, announcements), main admin (people, circles, reports, bans, notice); other people's credits made private
- [x] Delete account buttons in red (Settings pill + solid "Delete forever") (4 Dec)
- [x] **Testing mode** (4 Dec): registration closed by the database, testing popup on welcome and sign in, Terms and privacy page
- [ ] Real admin emails from the owner → swap into `app_admins` (SQL in STATUS.md)
- [ ] Groq fallback key added (user) and tested
- [x] Logo: owner picked a new concept (Finder handshake, 6 Dec)

## Day 6: Mon 7 Dec (Prove it and ship)

- [x] Evaluation script → AI metrics: 24/24, median 3.3 s (re-run 6 Dec)
- [ ] Small user test (3–5 people), record the numbers
- [x] README as a short project report with screenshots (6 Dec)
- [x] Deploy on Vercel → https://haatmilao.vercel.app (3 Dec, all screens checked at 375/414 px)
- [ ] Test on a real phone over mobile data

## Day 7: Tue 8 Dec (Submit)

- [ ] Record the demo video (40s–2min)
- [ ] Google Drive folder ("Anyone with the link can view")
- [ ] Submit the form, aiming for the afternoon, well before 11:59 PM
- [ ] Rehearse the 3-min pitch + 2-min Q&A; be able to explain every file
