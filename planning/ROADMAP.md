# Roadmap

The competition days are over. From 9 Dec the app is built for real-life use: polish one core flow at a time and add real users step by step.

> **3 Dec:** we are ahead. Days 2–5 core work is done (backend + all screens, tested end to end). Dates are only a guide now: tiers set the order (user, 3 Dec).
> Tick items as they are done. Move unfinished items to the next day.

## 15 Dec round 5 (owner list)

- [x] Home ring shorter, no overlap
- [x] Ivory / charcoal / orange light theme, obsidian / pearl / orange dark theme
- [x] Design rules as shared CSS; meta tags + share image
- [x] Cookie policy, sign-up consent box, Download my data, chat-lock explainer
- [x] Stay: hotel map in the tour chat tray (3D, pins, booking links)
- [x] Join link opens old chat keys at once; hold-to-record voice notes
- [ ] Owner: db push (theme default + invite keys), kb-sync
- [ ] Per-screen colour and a11y pass at 375/414 (light + dark), alt-text and label audit of every form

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
- [x] Tour chat end-to-end encrypted, with map, files and roles (7 Dec night, live, 10/10 live checks)
- [x] Google sign-in straight into the app; details later; age 13; city optional (7 Dec night, live, 6/6)
- [x] Footer always visible on signed-out pages (7 Dec night)
- [x] Push commit aa743ad (pushed with 80e3cd4)
- [x] Messenger-style tour chat: full screen, + tray, hold to reply/copy/pin, themes, one-tap emoji (7 Dec late, 18/18 checks on the build)
- [x] End-to-end encrypted voice and video calls (WebRTC, signals locked with the tour key)
- [x] Keyboard no longer cuts the screen; permissions in Settings; "Terms and Conditions" in full
- [x] Wider pages on tablets and laptops (Settings in two columns, Games/Tours/Credits wide)
- [x] Tour map: calmer tiles, numbered stops, flag pin, dashed route, trip card
- [x] Live tour chat test: 18/18 on haatmilao.vercel.app (7 Dec late)
- [x] Email code for new Google accounts + Gmail sender ready (c6ef200; migration live)
- [ ] Owner: Gmail app password -> config push -> deploy, then test the code emails
- [x] To-let photos, mark as rented/filled, delete ads, one-tap CV apply (a24ff94, 9/9 checks on the build)
- [x] Profile photos (a959798): Settings add/change/remove, 256 px square, public avatars bucket, removed with the account; e2e-profile-photo 4/4
- [x] Confirm-email screen has an X (cancel = sign out)
- [x] Tickets: full-screen viewer with Download and Share, My tickets in the + menu; own photo behind a chat (this phone only) (436bb28); e2e-tour-chat 23 checks
- [x] My way Your week like a sports tracker (dd3387b): km per mode, day bars, CO2 saved, latest trips; tripStats 5 tests; e2e-way-stats 5/5
- [x] Home freeze: not reproduced (e2e-home-back: every card, back, next tap < 0.5 s)
- [x] Games in dark mode fixed; purple removed from games
- [x] Calls end when nobody is left; chat shows the length, no Join (e2e-tour-chat 26 checks)
- [x] Gmail SMTP works (owner pushed a new app password, 7 Dec); code emails send
- [x] Live: 8/8 e2e scripts pass; check-site: 54 pages, links OK, no sideways scroll incl. rotation
- [x] Font preload deployed: welcome paint 2.4-3.1 s on slow 4G
- [x] Static first paint, crash screen, silent failures fixed, typo scan, Edge, contact form, /unslop, code review fixes, README + APK notes, speech, pen-drive zip
- [x] Demo video: 101 s MP4 1080x1920 with original music, every feature (scripts/demo-video.mjs)
- [x] Groq backup fixed (llama-3.3-70b shut down 16 Aug 2026 -> openai/gpt-oss-120b); ai-assistant deployed
- [ ] Owner deploys; measure live load; games only if time
- [x] Live check 7 Dec late: 10/10 e2e scripts pass (chat, opportunities, flow, tours, games, anticheat, relay, spare, twins, AI); headers, npm audit 0, no secrets in build or git; Gmail codes + Groq live
- [ ] Owner: real Google sign-up test (code window + email); admin/delete-account/details-later e2e need real inboxes now that codes are on
- [x] Google sign-in switched on (Google Cloud client + Supabase provider, 7 Dec late)
- [x] Deploy 80e3cd4: owner ran `npx vercel deploy --prod --yes` and `npx supabase functions deploy turn-credentials --no-verify-jwt --use-api --yes`

## Day 7: Tue 8 Dec

- [ ] Record the demo video (40s–2min)
- [ ] Google Drive folder ("Anyone with the link can view")
- [ ] Submit the form, aiming for the afternoon, well before 11:59 PM
- [ ] Be able to explain every file
- [x] Community wording (13 Dec): welcome, sign-in ring, About, Privacy, Terms, meta text and README intro match the v3 community app; checked at 375, 768 and 1440 px

## Owner feedback, 16 Dec
- [x] Phone ring fix, date boxes, photo mid-cover, notification sections and share (live)
- [x] Owner: db push + test for notification_sections, kb-sync (16 Dec)
- [ ] Owner: check the ring, date boxes and notifications on a real phone
- [x] Ring folds into the corner on scroll; close ring and 44 px buttons on phones
- [x] Profile passport, post places/tags/events/hashtags, story editor and ticket banners (code pushed 16 Dec)
- [x] Owner: deploy feed-scan, db push, SQL test (16 Dec)
- [x] Owner: kb-sync (16 Dec)
- [ ] Owner: test on two real phones
- [ ] Profile "community passport": cover, bubble curve, info, links
- [ ] Posts and stories: location, hashtags, tags, events (tour join request, game Play, date)
- [ ] Story editor (filters, text, stickers) and ticket-banner story tray

- [x] 22 Dec: PC full-width layout and tour members, leave and delete buttons (live).
- [x] 22 Dec: links fill in cities, dates and guests; phone welcome with ribbons; Apple "coming soon" button (live).
- [x] Deployed, pushed, help text synced (22 Dec)
- [ ] Owner: look at the new welcome page on a real phone
- [x] 22 Dec: phones: one page for welcome, sign in and sign up (live)

## New look (plan 2026-12-23)
- [x] Release 1: colours, welcome, Home, search, Create, refresh, reactions, Bangla switch (live 23 Dec)
- [x] Release 2: every other page, bigger text and buttons, Bangla per page (live 23 Dec)
- [x] Release 2 leftovers: swipe to delete a notification, database messages in Bangla (live 23 Dec)
- [x] Release 3: Events (tour, party, study, other) (live 23 Dec)
- [x] Release 4: private chat and recovery code (live 23 Dec)
- [x] Owner: ran node scripts/kb-sync.mjs (23 Dec, 49 chunks, 6 new)
- [x] Owner: decided 24 Dec, location for "helpers nearby" stays off
- [ ] Owner: two real phones: private chat, call ringing, push, swipe, recovery code
- [ ] Owner: try pull to refresh, search and the Bangla on a real phone

## Owner's 7 fixes (24 Dec)
- [x] Overlaps, PC theme switch, phone Home without quick buttons, big stories, fast animations, slide-to-react, icon-only phone bar (live 24 Dec)
- [ ] Owner: try hold-and-slide reactions on a real phone

## Owner's list of 24 Dec (plan: planning/plans/2026-12-24-pc-games-trips-ai.md)

- [x] Plan, HANDOFF.md and start prompt
- [x] Release 1: quick fixes (search box, side bar, Create button, stories, Active now)
- [x] Release 2: PC layout, back button, SDG icons, skeletons only where content loads
- [x] Release 3: Events (order, tools per type, hold menu with pin)
- [x] Release 4: Games (more platforms, upload page, My games, drafts, look options)
- [x] Release 5: Haatmilao AI (edge light, new panel)
- [x] Release 6: 3D trip map for tours
- [x] Release 7: leftovers
- [ ] Umami, page counts only (owner: free account and website id)
- [x] Release 8: last check of every page
- [x] Reminded 24 Dec: stay on Vercel, decide again before ads or fees

## Owner's list of 24 Dec, evening (plan: planning/plans/2026-12-24-post-studio.md)
- [x] Several photos on one story, own layouts (live)
- [x] Up to 10 photos and videos in a post, 11 looks, swipe view (live)
- [x] Free music with search and part picker (live)
- [x] Handshake tags with both profile pictures (live)
- [x] One place or a place per photo (live)
- [x] Setup guide in git: docs/SETUP.md
- [x] + first in the stories, posting in the background with progress (live)
- [x] Phone-number card no longer touches the Home header (live)
- [x] kb-sync (24 Dec)
- [ ] Owner: real iPhone test (moved to 25 Dec)

## Owner's findings of 24 Dec, late evening (a3d7b4e)
- [x] Story time bar keeps time (photo and video)
- [x] Sound of a video on or off, story and post; speaker button while watching
- [x] Stories fill the screen
- [x] Posting card solid
- [x] 61 more songs: Bangla, Hindi, raag, old records, lofi
- [x] Faster AI check (25 Dec)
- [x] kb-sync for the new text (25 Dec)

## Owner's list of 25 Dec (live)
- [x] Commit and push
- [x] Phone: bottom bar with Messages and Profile, menu button, fixed top bar, side bar without repeats
- [x] PC: side bar with Messages and Profile on top
- [x] Settings in topics
- [x] One place to choose the community
- [x] Photos and videos whole in the feed
- [x] Faster photos and videos: small copies, video waits for Play, links are kept
- [x] Reactions on stories
- [x] A moving scene behind the + of the stories
- [x] Deploy: feed-scan, database, website, kb-sync
- [x] Measure the speed on live
- [x] Posts with an original are published again

## Next: Fri 25 Dec 2026
- [ ] Owner's list with steps: planning/TOMORROWS_PROMPT.txt
- [ ] Fix what the owner finds on the real iPhone
- [ ] Umami, if the website id is there
- [ ] Real admin emails, if they are there

## Owner's list of 27 Dec 2026 (being built since 28 Dec; plan: planning/plans/2026-12-27-communities-push-private-events.md)
- [x] Release 1: feel of the app (main 3, 5; list 12, 16)
- [x] Release 2: real notifications and the job queue (main 7; list 25, 27, 28, 30)
- [x] Release 3: communities everywhere (main 1)
- [x] Release 4: any video, untouched (main 2; list 21)
- [x] Release 5: share what you made, private events (main 4, 6)
- [x] Release 6: tuition and stories people want to post (list 31, 32)
- [x] Release 7: speed and staying up (list 7-11, 25, 29)
- [x] Release 8: one look (list 1-4, 6, 13-15)
- [x] Release 9: safety and running it (list 17-20, 22-24, 26, 33, 34)
- [x] Release 10: first draft, critic, second pass

## Owner, 29 Dec
- [x] One Play for a game in a story, video previews on Home, looks for story cards, smoother bounce (29 Dec, late)
- [x] Only nudity is blurred
- [x] New bounce (spring)
- [x] Shared links open without an account, only to look at
- [x] Slide the glass of the bottom bar with a finger
- [x] Posts: add, remove and edit photos while editing; stickers, words, drawing, filters on photos and videos
- [x] Edit your own post (words, who sees it)
- [ ] Try the bounce and a shared link on a real phone

## Owner, 28 Dec evening
- [x] Built: blur instead of stopping, crop window, swipe down to close, smooth bounce, centred story scene
- [x] Live, feed-live-check and pen-check pass
- [ ] Try crop, swipe down and the bounce on a real phone

## Owner's wishes of 2 Jan 2027 (plan: planning/plans/2027-01-02-home-stage-video-tools.md)

- [x] A. New top of Home on phones: folding Dhaka pictures, line per section, temperature
- [x] B. Hold for 2x, speeds, Save, Message, Share, Copy, saved posts, 30 files, 20,000 letters, 90-second stories
- [ ] Owner: both on a real iPhone
