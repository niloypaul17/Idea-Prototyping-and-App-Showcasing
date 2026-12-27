# Haatmilao: PC fixes, games manager, trip map, new AI look, leftovers

## Context

The owner used the live app on PC and phone and listed what is wrong or missing. This plan covers every item on that list, the five service suggestions, and the work left over from earlier sessions.

**No product code is written now.** The owner wants everything planned and stored first, and will start the work later with a prompt.

### What happens right after this plan is approved (documents only, then stop)

1. Copy this plan to `planning/plans/2026-12-24-pc-games-trips-ai.md` as a tick list.
2. Create `planning/HANDOFF.md` with six headings: **Goal, Where we are now, Files we are working on, What changed, What failed, What comes next**.
3. Add one rule to `CLAUDE.md`: update `planning/HANDOFF.md` after every step, and read it at the start of a session.
4. Update `planning/STATUS.md`, `ROADMAP.md`, `TOMORROWS_PROMPT.txt` (start prompt below) and the decisions log in `PROJECT_DETAILS.md`.
5. Give the owner the start prompt. Stop.

`planning/` and `CLAUDE.md` are kept out of Git on purpose, so nothing is committed or deployed.

### Start prompt (for the owner to paste)

> Start the work. Read planning/HANDOFF.md, planning/STATUS.md and planning/plans/2026-12-24-pc-games-trips-ai.md. Do the releases in order, from the first box that is not ticked. After each release: build, test, check on 375, 414, 1280, 1440 and 1920 px in light and dark, deploy, commit, pull, push, and update HANDOFF.md. Go on to the next release without asking. Stop only for money, risk of losing user data, or a step only I can do. Remind me about the Cloudflare choice at the end.

## Owner's decisions (24 Dec)

| Topic | Decision |
|---|---|
| Hosting | Stay on Vercel for now. **Remind the owner later** |
| Trip path | Stays on the phone; the person may share it with the tour group at the end |
| Helpers nearby | Stays off, nothing stored |
| Analytics | Add Umami, page counts only |

## Service suggestions

| Service | Choice | Why |
|---|---|---|
| Cloudflare hosting | Later, owner decides | Static files are free with no request limit. Vercel's free plan is for non-commercial use only, so ask again before any ads, fees or sponsors |
| Neon database | No | Login rules, live chat, file rules and functions are all built on Supabase. Moving means rebuilding the backend for no gain |
| Cloudflare R2 | Not now | 10 GB free, but whether it needs a card is not confirmed. Look again when Supabase storage is about 70% full; no card means no R2 |
| Supabase Auth | Already used | Nothing to do |
| Umami | Yes, release 7 | Listed at about 100,000 free events a month. Check the limit and that no card is asked at sign-up |

## Is it legal to name and link other game platforms?

Generally yes. Naming a site and linking to a game's own page there is normal. Keep these rules: the uploader made the game or has permission, names are plain text (no logos, no hint of partnership), Haatmilao does not copy files from those sites, and Report plus admin removal stay. This is general information, not legal advice.

New notice text:

> Only upload or link games you made or have permission to share. Browser games are one .html file with everything inside (pictures and sounds too). For other platforms, add a .zip or .apk, or link to your game's page on itch.io, Steam, Epic Games, GOG, Google Play, App Store, Microsoft Store, GitHub, GitLab, Game Jolt, Newgrounds, Google Drive, Dropbox or MediaFire. Harmful files mean a permanent ban.

---

## Release 1: quick fixes, all devices

- [x] **Search box closes on an outside tap (PC 1).** Cause: it stays open while any text is left (`active` in `liquid-glass/glass-search.tsx`). Fix in `SearchGlass.tsx`: a pointer press outside clears and closes it; add an X button. Leave the kit file alone.
- [x] **Side bar turns clear when switching modes (Mobile 1).** Cause: the blur drops out during the theme animation. Fix in `drawer.css`: a more solid fill only while `theme-ink` or `theme-fade` is on. Normal glass stays clear.
- [x] **Remove the Haatmilao AI row from the side bar (Mobile 2).** `SideDrawer.tsx`. The AI button in the top bar stays.
- [x] **Create button: glass again, fast (Mobile 3).** Restyle `CreateMenu.tsx` / `create.css` with the CSS glass classes. Do not bring back the WebGL engine: it froze Create for a second. Open and close in 150 ms or less.
- [x] **Stories smaller (Other 2).** `feed/stories.css`: about 104 x 156 on phones (from 132 x 212) and 132 x 200 on PC. Shrink the inner avatar and icons in `Stories.tsx`. Three must fit at 375 px.
- [x] **Active now shows only help (Other 1).** Drop tours from `lib/active.ts`, `useActive.tsx` and `pages/Active.tsx`. `Notifications.tsx` also uses it: check that event notices still show. Update `tests/active.test.ts` first.

## Release 2: PC layout, back button, loading

- [x] **Back button on every page (PC 7).** One shared button in `PageHeader` (`ui.tsx`), shown on PC on every page except Home. It goes back, or to the parent section if the page was opened from a link. Replace the hand-made ones (About, Legal, Contact, Join) so none is doubled. Pages without `PageHeader` get the same button.
- [x] **My way (PC 2).** `MyWay.tsx` / `WayStats.tsx`: on PC, "Your week" sits beside the trip form, same side padding, space at the bottom.
- [x] **About & impact (PC 12).** `About.tsx`: a real PC layout using the page width (wheel beside the text, cards in columns).
- [x] **SDG wheel icons, all devices.** `SdgWheel.tsx` draws only numbers today. Add the 17 official icons as local files. The UN allows informational, non-commercial use under its guidelines: do not alter them, link to the UN site, and add the required support line. Read the current guideline PDF first.
- [x] **Skeletons only where content loads (Other 4).** `Spinner` replaces whole pages today. The header, tabs, buttons and forms stay; only the loading part shows a skeleton in the shape of its content (row, card, chat). Fix the early returns in `MyWay`, `ArcadeUpload`, `ArcadeGame`, `Tour`, `Chat`, `PostDetail`, `Opportunity`, `Admin*`, `CircleAdmin` and the page fallback in `AppShell.tsx` / `App.tsx`.
- [x] **PC sweep, first pass.** (script DONE in release 1: 480 looks in 50 s) Update `scripts/wide-check.mjs` (it still uses the old `/tours` addresses): add missing pages, and report overlaps, big empty gaps and content past the edge. Fix what it finds on every page.

## Release 3: Events

- [x] **Order (PC 8).** `Tours.tsx`: "Have an invite code?" and "Going somewhere?" move above the active events. On phones the invite code is on top too.
- [x] **Tools match the event type (PC 9).** Cause: the cost example "Bus tickets" and the checklist examples in `Tour.tsx` are fixed text. Put examples per type in `lib/events.ts`:

  | Type | Cost examples | Checklist examples |
  |---|---|---|
  | Tour | bus tickets, hotel, food | power bank, first-aid kit |
  | Party | cake, decoration, food | candles, speaker |
  | Study | study materials, subscription, printing | notes, calculator |
  | Other | food, transport | general items |

  Tickets, hotels and travel appear only in tours. Check `ChatTray`, `TourFiles` (Tickets filter), `TourChat`, `TourNew` and shared hotel links for leaks. Extend `tests/events.test.ts`.
- [x] **Hold an event for a menu (PC 11).** Move `useHold` out of `TourChat.tsx` into `src/hooks/useHold.ts` and reuse it on `EventCard`. PC also gets right-click and a "…" button. Menu in the existing `Sheet`: Open, Pin or Unpin, Mute, Mark as read, Copy invite code, Share invite, Leave; the admin also gets Cancel and Delete. Reuse `shareInvite`, `leave_tour`, `delete_tour`, `cancel_tour`, `mark_chat_read`, with the same confirm steps and rules as `LeaveActions`.
- [x] **Database:** add `pinned_at` to `chat_prefs`; `set_chat_prefs` gets an optional `p_pinned` so phones with the old version keep working. Pinned events come first and win over the drag order.

## Release 4: Games (PC 3, 4, 5, 6)

- [x] **New notice text** (above) and matching error texts in `ArcadeUpload.tsx`, `gameHub.ts` and the database.
- [x] **More platforms.** Extend `hub_link_ok` with Steam, Epic, GOG, Microsoft Store and Newgrounds. No link shorteners. Allow up to 4 links per game, each button named after its site.
- [x] **Upload page gaps.** Cause: notice, cards, error and buttons are all loose items in one auto grid. New PC layout: form on the left in ordered sections, live preview fixed on the right, buttons at the end.
- [x] **"My games" tab, PC only.** New page `/games/mine`, third tab under Games. Lists every game the person uploaded with status, version, plays, rating, scan result and reject reason. Actions: new version with "What's new", change look, edit details, open page, delete. Phones keep today's list and Edit.
- [x] **Live games stay online during review.** Today any edit takes the game offline until an admin approves it. Store the edit as a draft; the public page changes only on approval. `GameReview.tsx` shows old and new. Look-only changes (fixed safe choices) go live at once.
- [x] **More look options, PC only:** wide banner picture, 3 page layouts, 3 fonts already in the app, button style, screenshot layout, feature list, controls text, credits, trailer link. Everything is plain text or a fixed choice, never HTML or CSS from the user. The server checks every value.
- [x] **Trap:** saving from a phone must keep the PC-only values, not wipe them.
- [x] **Game page** (`ArcadeGame.tsx`) uses the new options on every device.
- [x] SQL tests in `tests/sql/game_hub.test.sql`: only the owner can edit, bad links and bad look values are refused, a draft never shows to others. Read `game-scan` first: it must scan a draft's new file. If it changes, the owner deploys it with a `!` command.

## Release 5: Haatmilao AI (Other 3)

- [x] **Edge light.** On press, a thin colourful line starts at the screen edge nearest the pressed button, runs both ways round the display, meets on the far side, then settles to a quiet glow. It brightens while listening. Colours come from the app's rickshaw-art palette, no purple. Similar to the old Siri idea, not a copy.
- [x] One CSS ring with an animated mask; the start point comes from the click event that `AiLauncher` already passes. Remove the old rings (`lib/wave.ts`, `tests/wave.test.ts`) once nothing uses them.
- [x] **New AI panel.** Phone: bottom sheet. PC: panel on the right, so the page stays readable. Simple header, starter questions that fit the open page, answers as clean text, one input with mic and send. All current actions, limits and safety checks stay.
- [x] Target 60 frames a second. With "reduce motion" on, the line fades in without running.

## Release 6: 3D trip map, tours only (PC 10, all devices)

- [x] **Tours get a new Trip map; party, study and other keep the simple map** with no tracking and no route picture.
- [x] `src/components/tour/TripMap.tsx`: MapLibre + OpenFreeMap, already used in `StayMap.tsx` (free, no key). Share its style address and worker setup instead of copying. Existing checkpoints and check-ins stay.
- [x] **Recording:** pick walk, run, cycle, rickshaw, CNG, bus, car, train or boat; Start, Pause, Change, Stop. The line's colour shows how each part was travelled. Live distance, time and speed.
- [x] **Storage:** points are saved on the phone as they come (IndexedDB), so a closed tab loses nothing.
- [x] **Limit to say clearly in the app:** a web app cannot track with the screen off. Keep the screen awake with Wake Lock while recording, and show gaps as gaps, not as made-up lines.
- [x] `src/lib/trip.ts`, tests first: drop bad GPS points and jumps, distance, time per travel type, shorten the path to 500 points.
- [x] **End of trip:** 3D replay along the path, places visited, distance and time per travel type.
- [x] **Picture for social media:** 4:5 and 9:16, built from the map with title, dates and numbers, and the required map credit. The first and last 200 m are hidden by default, so a home is not shown.
- [x] **Share with the group:** new table `tour_trips`; only members read, only the maker adds or deletes, tours only, with size and count limits. Deleted with the account, included in "Download my data", explained on the Privacy page. SQL tests for each rule.

## Release 7: Umami and leftovers

- [ ] **Umami, page counts only (waits for the owner's website id).** Owner makes the free account and gives the website id (not secret). Send address patterns such as `/events/:id`, never real ids, invite codes or search words; nothing from chats. Update the content rules in `vercel.json` and the Privacy and Cookies pages in the same release.
- [x] People search: limit on how often one person can search.
- [x] Report button on comments; comments and own chat messages in "Download my data" (chats are unlocked on the phone only).
- [x] Storage clean-up: relay photos after 30 days, files of rejected or deleted games, old versions.
- [x] Repair outdated `tests/sql` files and `scripts/e2e-relay.mjs`; old wording in README; unused design rules.
- [x] `/stay` overlap check in dark, at 414 and 1024 px, and in Bangla.

## Release 8: last check of every page

- [x] Every page and tab at 375, 414, 768, 1024, 1280, 1440 and 1920 px, light and dark, English and Bangla: overlaps, gaps, sideways scroll, cut text.
- [x] `/unslop` on every new screen; contrast and accessibility scripts.
- [x] **Remind the owner: Cloudflare or Vercel?**

## Only the owner can do

- Create the Umami account; deploy any changed Supabase function (exact `!` commands given).
- Real-phone tests: hold and slide reactions, private chat, ringing calls, push, recovery code, pull to refresh, and a real recorded trip.
- Real admin emails for `app_admins`; a native Bangla reader; HawkScan key (optional).

## Rules while building

- Migration names must sort after `20270103090000`. Migrations only add things; SQL tests pass before the push to live.
- Every new text gets Bangla in `src/lib/bn.ts` (`node scripts/bn-missing.mjs`).
- Releases 4, 5 and 6 each start with a short detailed step list, tests first for logic.
- Free only, no keys in client code, no code emails on the live project, no names in tracked files, glass stays clear.
- Leave the untracked `.claude/skills/`, `skills-lock.json` and `scripts/story-live-check.mjs` alone.

## Verification, every release

1. `npm run build`, `npm test`, `npm run lint`, `npm run security`.
2. SQL tests for each migration, in a rolled-back transaction.
3. Deploy, then check the live address with `scripts/wide-check.mjs`, `a11y-check.mjs` and the fitting `e2e-*.mjs` (`e2e-tours`, `e2e-game-hub`, `e2e-game-upload-ui`).
4. By hand: outside tap closes search; mode switch with the side bar open; a study event shows no ticket or hotel; a non-owner cannot edit a game; a phone edit keeps the PC look; a recorded trip survives a reload; a non-member cannot read a shared trip.
5. Update HANDOFF, STATUS, ROADMAP and TOMORROWS_PROMPT. Write down failures as they are.

**Biggest risks:** release 4 changes how live games are stored, and release 6 depends on phone GPS, which only a real trip can prove.
