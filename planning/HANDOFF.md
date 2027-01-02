# Handoff

Read this first. Update it after every step. Keep it short: move old lines out of "What changed" when a release is finished (STATUS.md keeps the history).

Last updated: 2 Jan 2027

## Goal

**The owner's two wishes of 2 Jan 2027 are BUILT and LIVE:** A. a new top of Home on phones, B. videos, full screen and saved posts on every device. Plan: `planning/plans/2027-01-02-home-stage-video-tools.md`. Left: a real phone (`planning/TOMORROWS_PROMPT.txt`, 20 and 21).

**The owner's list of 27 Dec 2026 is BUILT and LIVE (28 Dec): all ten releases.** What is left needs the owner or a real phone: `planning/TOMORROWS_PROMPT.txt`. Ten releases: feel of the app, real notifications with a job queue, communities everywhere, any-length untouched video, sharing and private events, tuition and story fun, speed, one look, safety, critic and second pass. Plan with tick boxes: `planning/plans/2026-12-27-communities-push-private-events.md`.

Before that (done):

Fix everything on the owner's 24 Dec list (PC, phone, other), add the games manager and the 3D trip map, give Haatmilao AI its new look, and finish the older leftovers. Everything free and safe.

Full plan with tick boxes: `planning/plans/2026-12-24-pc-games-trips-ai.md`

| Release | What | State |
|---|---|---|
| 1 | Quick fixes: search box, side bar, Create button, stories, Active now | DONE, live 24 Dec |
| 2 | PC layout, back button, SDG icons, skeletons | DONE, live 24 Dec (754a55c) |
| 3 | Events: order, tools per type, hold menu with pin | DONE, live 24 Dec |
| 4 | Games: links, upload page, My games, drafts, look options | DONE, live 24 Dec |
| 5 | Haatmilao AI: edge light and new panel | DONE, live 24 Dec |
| 6 | 3D trip map for tours | DONE, live 24 Dec |
| 7 | Umami and leftovers | DONE except Umami (owner), live 24 Dec |
| 8 | Last check of every page | DONE, live 24 Dec (95e7f21) |

## Where we are now

- **2 Jan, late: words on a background, in posts and stories. LIVE.** `lib/papers.ts` has eight drawings of our own (SVG, nothing is loaded) and picks black or white words for any colour; `feed/Paper.tsx` shows and chooses them. A post saves only the name (`extras.paper`, migration 20270118090000); `photo` = the one photo of the post lies behind the words. Up to 280 letters and 10 lines, otherwise a normal post. A story of words is the background as a picture plus a text that can be moved (`StoryEditor`, prop `paper`). Test: `node scripts/e2e-words.mjs [dist|url] [chrome|webkit]`. Not built: another background for a post that is already up.
- **2 Jan, night: no pause button for animations; post videos start by themselves. LIVE.** `lib/autoPlay.ts`: one at a time, the one nearest to the middle, without sound until somebody taps a speaker (browsers demand that), never with data saver, reduced motion or under a blur. Stopped by hand it stays so until it has left the screen. Part two of a long film is loaded only after a tap or near the end of part one. Test: `ONLY=auto node scripts/e2e-video-tools.mjs`, also with `ENGINE=webkit`.
- **2 Jan, evening: top of Home, second round. LIVE.** Dots instead of icons; 24 px lower; a new picture about every 3 s (was 7; `STAY`), the fold itself stays calm at 0.9 s (`FOLD`, owner: only the wait should be short); the top stays (`position: sticky`) and blurs while the feed slides over it; greeting and degrees on one line.
  - Three layers in `stage/scenes.ts`: `scene()` (the street, on the canvas, folds), `figure()` (rickshaw, wheel, bus... moves) and `panel()` (the board). Board, name and button are one element (`.stage-board`), so the button cannot slip. How each one moves: `stage.css`, classes `mv-...`.
  - Page headers (`.page-head`) are lower: about 76 px instead of 102 on phones, 104 instead of 132 on computers.
  - Bangla: no letter-spacing, room for the words in the top bar, game pages, reactions, post window. `CUTS=1 HL=bn node scripts/wide-check.mjs dist` finds shortened and sliced text; what it still shows are titles people wrote.
- **2 Jan, B: hold for 2x, speeds, Save, Message, Share, Copy, saved posts, bigger posts, 90-second stories. LIVE** (database 20270117090000, website, kb-sync) and checked there.
  - One player for every post video: `feed/PartsPlayer.tsx` (the browser's own controls are gone, they swallow a long press). Hold: `hooks/useHoldZone.ts`. Full screen: `feed/FullMedia.tsx`, its bar and the "..." menu: `feed/PostTools.tsx` with `lib/postActions.ts`.
  - `/saved` (`pages/Saved.tsx`): table `saved_posts`, read through `saved_page`, which asks `feed_page`, so a post that is gone or not for me never shows.
  - Limits: `MAX_FILES` 30, `MAX_LETTERS` 20,000 (`lib/feed.ts`, and the same in the database). Stories: `lib/storyCut.ts`, `feed/StoryCut.tsx`, cut without re-encoding at the full picture before the chosen start.
  - A sheet opened inside the full screen goes into `[data-sheets]` (`Sheet.tsx`), or the dialog would cover it.
- **2 Jan, A: new top of Home, phones only. LIVE** (6377f5d). `HomeStage.tsx`, `stage/scenes.ts`, `lib/fold.ts`, `lib/weather.ts`, `api/weather.ts` (MET Norway, no key). Computers keep `HomeHead.tsx`.

- **29 Dec, late: one Play for a game, video previews on Home, looks for the cards of shared things, a smoother bounce. LIVE.**
  - Play on a post or story opens the game's page with `state: { play: true }` and the game starts; while it runs the page has no Play button of its own (`GameFace` `playing`). Only the game's own start button is left.
  - `Peek` in `feed/Stories.tsx`: the first 4 seconds of a video story on its ticket, silent, only while on the screen, not with data saver or reduced motion, never for a blurred video of somebody else.
  - `lib/shareCard.ts`: 4 looks, 6 colours; tool "Look" in `StoryEditor` (only when it came from ShareAfter). Only before posting, not on a story that is up.
  - Bounce: the page gets its own layer while it moves (`lib/elastic.ts`), the petals of Home are drawn 12 times a second. Pausing the page's animations during the pull was tried and made one long stop of 300 ms: do not do it again. Measure: `node scripts/bounce-check.mjs [dist|url]`.
  - Test: `node scripts/e2e-story-game.mjs [dist|url]`.
- **29 Dec, evening: the glass of the phone's bottom bar can be slid with a finger.** `hooks/useGlassSwipe.ts`, `BottomNav` in AppShell, `.nav-blob` in index.css; test: `node scripts/e2e-feel.mjs [dist|url]`.
- **29 Dec, night: photos in posts. LIVE.** While changing or writing a post: add and take out photos and videos, and put stickers, words, a drawing and a filter on each (`feed/MediaEditor.tsx`, `MediaTile`, `DressArt`, `EditTools` shared with stories; `extras.dress`, one entry per file, files untouched). Database: 20270116090000 (`edit_feed_post` with p_media and p_dress, `can_add_later`, 10 new checks an hour). New files, new drawings and blurred posts go back to pending until checked; a checked file cannot be replaced. Tests: `node scripts/e2e-edit-photos.mjs [dist|url]`, `node scripts/edit-live-check.mjs`.
- **Same night: sexual pictures of children are refused, not blurred** (category `child` in `_shared/postCheck.ts`; also what Gemini itself calls PROHIBITED_CONTENT). Only tested with made-up AI answers.
- **Same night: the glass of the bottom bar no longer lags** (`useGlassSwipe.ts` moves it without React, the page's animations rest meanwhile; measure: `node scripts/nav-slide-check.mjs [dist|url]`).
- **29 Dec, later: people can edit their own post (words, who sees it). LIVE.** `feed/EditPost.tsx`, `editPost`/`newest` in `lib/feed.ts`, database `edit_feed_post` (20270115090000). Photos, videos, place and tags stay; a post hidden after reports cannot be edited; it shows "Edited" (`extras.edited`). Tests: `node scripts/e2e-edit-post.mjs [dist|url]`, `node scripts/edit-live-check.mjs`.
- **29 Dec: only nudity is blurred, a new bounce, and shared links without an account. All LIVE and checked there (feed-live-check, pen-check, shared-live-check, e2e-shared, e2e-blur-swipe, e2e-feel).** Open: a real phone; `git status` shows whether the commits are pushed. Test: `node scripts/e2e-shared.mjs [dist|url]`, `ONLY=feed node scripts/e2e-blur-swipe.mjs`.
  - Blur: `_shared/postCheck.ts` asks one question about posts and stories (`NUDITY`); profiles keep all rules (`SYSTEM`). A picture Gemini refuses to look at counts as nudity. Words alone are not checked any more, so the box "Check with Haatmilao AI" is gone. After 3 failed tries a post goes up clear and without the tick (`publish_unread`). `blur_post` takes only 'sexual' (migration 20270114090000, it also cleared the older blurs).
  - Bounce: `settle()` in `lib/elastic.ts`, a spring that starts at the speed of the finger or scroll. Before, the release started at full speed and a flick stopped dead before a small bump.
  - Shared links: `lib/shared.ts` (which addresses), `pages/Shared.tsx`, Edge Function `shared`, database `shared_view` (20270114100000, server only). Public posts, open jobs, rooms, games, events by invite code; of help requests the title, only when open to people nearby. After signing in people come back to the link (`lib/afterLogin.ts`).
- **28 Dec, evening: owner's five wishes are LIVE** (database, website, feed-scan, worker, kb-sync) and checked there with the real AI. Open: a real phone.
  - Blur: `extras.blur` = why (`BLUR` in `lib/extras.ts`), set only by `blur_post` (migration 20270113090000). `feed/Veil.tsx` for posts, `.st-veil` in the story viewer. After 3 failed tries of a busy AI the post goes up blurred as "Could not be checked" (`goUpUnread`). Still refused: a file that is no photo or video at all, and profiles (words and cover) as before. Posts refused earlier stay refused.
  - Crop: `CropPhoto.tsx` and `lib/crop.ts`. The cover is 2:1 everywhere now (it was saved 3:1 and shown about 2:1, so its sides were lost).
  - Swipe: `hooks/useSwipeDown.ts` (FullMedia and the story viewer). Bounce: `lib/elastic.ts`.
  - The spacing script of Release 8 had rounded the numbers that centre things (-42 to -48): fixed in stories.css and parts.css. Centre with `translate: -50% -50%`, not with a number.
  - Test: `node scripts/e2e-blur-swipe.mjs [dist|url]` (ONLY=feed|crop).
- **28 Dec: all ten releases of the 27 Dec plan are LIVE.** Nothing is half done. Tests: `node scripts/e2e-feel.mjs [dist|url]`, `node scripts/e2e-communities.mjs [dist|url]`, `node scripts/e2e-push.mjs` (live only, real pushes).
  - Release 1: `lib/elastic.ts` (pages give, bars stand still), `lib/trail.ts` (back = one level up), `lib/press.ts`.
  - Release 2: table `jobs`, Edge Function `worker` (woken by the database through pg_net and each minute by pg_cron), `_shared/notes.ts` (Bangla of notifications, one list for app and pushes), `lib/push.ts` (`signOutHere`, `keepDevice`), Admin > Inbox shows failed jobs.
  - Release 3: `lib/community.ts` (which community counts), `useSession` gives `chosen` (null = All) and `circle` (one for screens that need one), `NeedCommunity.tsx`, `feed/AudiencePick.tsx`, migration 20270112100000. The live project has only one community, so the browser test adds a second one inside the browser.
  - Release 4: `lib/videoParts.ts` cuts an original at key frames without re-encoding (proof: `node scripts/parts-check.mjs`), `lib/media.ts` makes the 1080p copy in parts, `createPost` keeps a `Way` (what is up already) so a broken line goes on, `feed/PartsPlayer.tsx` plays parts as one film. Media item: `parts`, `hdParts` = `[{p, s}]`. The AI check is in `_shared/postCheck.ts` (used by `feed-scan` and `worker`), big files are read by `scan` jobs; originals wait in `feed_posts.held`. Migration 20270112110000. Admin > Storage. Tests: `scripts/e2e-long-video.mjs`, `WHO=rafi node scripts/scan-time.mjs long` (real check: 130 s film up after 45 s, original after 71 s).
  - Release 5: `components/ShareAfter.tsx` (sheet and button; a page that just made something navigates with `state: { share: 'new' }`), `lib/shareCard.ts` (story picture), `tour/EventEntry.tsx` (Open or Private), `tour/Happening.tsx`, `AnswerJoin` in `JoinRequests.tsx`. The database decides everything: `event_card` (what a card in a post shows), `enter_event` (join or ask), `join_event`, `open_events`; migrations 20270112120000 and 121000. Events from before are `entry = 'old'`: code joins, a post asks. Test: `node scripts/e2e-share-events.mjs [dist|url]`. New Bangla: `python scripts/bn-add.py < lines "English => Bangla"`.
  - Release 6: tuition is a kind of `listings` (pay = `rent`, wished tutor = `for_whom`, place = `work_mode`; `TuitionFields.tsx`; migration 20270112130000). Stories: gestures in `StoryStage.tsx`, `StoryLive.tsx` (cards people use; the viewer has a layer of its own for them), `StoryTools.tsx` (pen, Ask), `story_answers` table and `answer_story` (20270112131000), `_shared/penPng.ts` turns a drawing into a picture for the AI. Tests: `node scripts/e2e-tuition.mjs`, `node scripts/e2e-story-fun.mjs` (ONLY=make|watch), `WHO=rafi node scripts/pen-check.mjs` (live AI). To change one line of a long database function a migration uses `pg_temp.change`.
  - Release 7: every call of the Supabase client goes through `src/lib/net.ts` (a NEW read-only database function must be added to `READS`, the test checks it is `stable`); `once.ts` + `client_key` column (migration 20270112140000) stop double posts; `kept.ts` keeps lists on the device; `Windowed.tsx` for posts, class `cv` for rows; `LoadFailed` in `ui.tsx`; `ErrorBoundary part=...`; `api/gone.ts` answers for missing app files, so that a "not found" is not kept for a year. Chats are not windowed (50 messages at a time, and jumping to a message needs all of them). Tests: `node scripts/e2e-net.mjs`, `node scripts/speed.mjs`.
  - Release 8: the scale is written in `DESIGN_GUIDE.md`; 160 files were converted by a script, so look at a page before trusting an old size. Checks: `design-check`, `contrast-check` (reads the real colours now; before it checked old ones), `e2e-keyboard`.
  - Release 9: `_shared/cors.ts` refuses foreign websites and anything but JSON (a new function must use `withCors`, a test checks it); `at_most` trigger limits what one person adds (new tables need it: `tests/sql/server_checks.test.sql`); `ai_requests` lies in monthly parts in the schema `private`; `npm run migrations` before every database push; `/api/health`; `docs/SCALING.md`. Styles written into the page are refused by the CSP: put them in a file (`liquid-glass/glass.css`).
  - Release 10 (critic twice, then a full pass): a block counts in events, ads, their chats and story answers (20270112160000); a list that did not load says so with "Try again" and never "nothing here" (a page keeps `null` until a real answer; `badId()` in `lib/supabase.ts` tells "not found" from "not loaded"; test `node scripts/e2e-offline.mjs [dist|url]`); the AI check reads every word of a post (before only the first 2000 letters, so the place, event and stickers of a full post went unread; `tests/postCheck.test.ts`); Google closed `gemini-2.5-flash` and `-lite`, the spare is now `gemini-3.5-flash-lite` everywhere; one lost request no longer hides tags and story tools (`has()` in `lib/feed.ts`); an event link survives joining the first community. Do not run `vite build` while a `dist` test runs: it empties `dist`.
  - **Found: pushes had never worked at all.** The Edge Functions' role had no rights on `notifications`; the error was swallowed. Rights added (20270112092000). The local test database gave every right by itself and hid it; it no longer does (`scripts/sql-tests.mjs`). A new table needs its own `grant ... to service_role`.

- **27 Dec: only the plan was written. No app code, database or deploy was touched.** A fresh reviewer checked the plan against the code (15 findings, all worked in). Bugs found while planning, still live: pushes go out only after chat messages; the push icon `icon-192-v3.png` is missing; a failed push is lost; a phone stays subscribed after signing out; the clean-up deletes the oldest originals above 500 MB together.

- **25 Dec: bars, side bars, settings, fast and whole photos, story reactions: LIVE and pushed (last commit 9f65ed6).** Checked on live after it: check-site passed (115 pages), a11y-check 0 findings. feed-scan, both migrations, website and kb-sync are deployed. Plan: `planning/plans/2026-12-25-bars-settings-media.md`. Nothing is half done.
- Measured on live, 25 Dec (phone, 10 Mbit): second visit 0 KB and at once (before: everything again, 1.3 to 2.4 s). AI check: words 6.4 s, photo 3.4 s, photo with small picture 4.6 s, video 12.3 s, photo with original 7.6 s (original joins at 19 s), video with original 12.5 s (33 s).

- Release 1 is live, checked on the live address (all pages, 5 widths, light and dark) and pushed. Release 2 is live too (one back button on every PC page, icons load, 500 looks without findings when run alone). Release 3 is live (menu test passes on the live address). Release 4 is live. Release 5 is live. Release 6 is live. Release 7 is live except Umami. Release 8 is live. All 8 releases are done except Umami, which waits for the owner.

- After the releases: photos and videos in full quality, the AI pop-up, then the post studio (06e96ff) and posting in the background (88be830). All live.
- Owner's findings of 24 Dec, evening (a3d7b4e, website live): time bar, sound on/off, full screen stories, solid posting card, 61 more songs. The faster AI check is live since 25 Dec.

## Files we are working on

25 Dec: `feed/{MediaLook,Stories,AddScene,Feed}.tsx`, `lib/{feed,media,mediaLinks,shapes}.ts`, `navItems.ts`, `AppShell.tsx`, `SideDrawer.tsx`, `pages/Settings.tsx` with `SettingsParts.tsx`, `supabase/functions/feed-scan`.

The live functions are the same as the repo (25 Dec).

## What changed

- 25 Dec, bars: `BAR_ROWS`, `SIDE_GROUPS`, `SHORTCUTS`, `DRAWER_ROWS` in `navItems.ts` say what is where; `tests/nav.test.ts` fails when the phone side bar repeats something from Home or a bar. The top bar is `position: fixed`.
- 25 Dec, settings: a list in groups, one address per topic (`/settings/profile`, `/settings/data`...). From 1024 px the list stays on the left. Old links (`#private`, `#emails`) still work.
- 25 Dec, photos: `rows()` in `lib/shapes.ts` gives every photo of a mosaic its own shape. New posts carry a small picture (`n-s.jpg`, field `low`) and the size (`w`, `h`); a video waits for Play. `lib/mediaLinks.ts` keeps signed links 12 hours on the device, so the second visit uses the browser's own copy; signing out forgets them. Small pictures are sent last: the database counts files, and what the post needs must fit first.
- 25 Dec, stories: reactions while watching (the story waits while a finger chooses), the author sees who gave what. In `Viewer` the address now carries the id of its story: before, a video story was first drawn with the address of the photo before it.
- 25 Dec, test: `node scripts/e2e-feed-look.mjs [dist|url]` (whole photos, small copies, bars, reactions, sign-out). `e2e-posting.mjs` has a post of ten big photos.

- Release 1: search closes on an outside press and has an X; Create menu is clear glass (140 ms); stories 104x156 / 132x200; Active now shows help and relay only; no AI row in the side bar; the side bar stays solid for the half second a theme switch takes.
- Release 2: `BackButton` in ui.tsx (goes back, or to `parentOf(path)`); `Spinner shape=rows|post|card|chat|profile`, `PageLoading` while a page downloads; About is a PC page with the 17 official UN icons (`public/sdg/`). UN rules: nothing on, inside or faded on the wheel, so the icons sit beside it; `SdgWheel.tsx` says why.
- Release 3: hold, right-click or "…" on an event opens `components/tour/EventMenu.tsx`; `hooks/useHold.ts` is shared with the chat and swallows the tap when the finger is lifted (it used to press the row under it); leave/cancel/delete/share live in `lib/eventActions.ts`; examples per type in `lib/events.ts`; pins in `chat_prefs.pinned_at` (migration 20270104090000). Test: `node scripts/e2e-event-menu.mjs [dist|url]`.
- Release 4: `components/GameFace.tsx` draws a game page for both the live page and the upload preview; an edit of a live game is a row in `hub_drafts` until an admin approves it (migration 20270105090000); look = fixed choices, live at once through `set_game_look`; a phone sends `p_extra: null` so computer-only values stay; `game-scan` scans a draft's file (deployed). Tests: `node scripts/e2e-game-drafts.mjs` and `scripts/e2e-game-hub.mjs [dist|url]`.
- Found on the way: the site's CSP had blocked `/play-frame.html` since 15 Dec, so no browser game could start. Fixed with `frame-src 'self'`; `scripts/lib/dist.mjs` now uses per-page headers, so the local check sees it too.
- Release 5: the light is bars that grow (`lib/edge.ts`), the first questions follow the page (`lib/starters.ts`), test `node scripts/e2e-ai-panel.mjs [dist|url]`. The AI's knowledge (`supabase/kb/*.md`, then `npm run kb`, deploy `kb-sync`, `node scripts/kb-sync.mjs`) now covers pins, My games, new links, data download, fake jobs, renting and who can read messages; every first question was asked live. On this PC a phone slowed 4 times still drops some frames while the panel rises: only a real phone can tell.
- Release 6: tours have a 3D trip map (`TripMap.tsx`, maths in `lib/trip.ts`, recording in `lib/tripRecorder.ts` on the phone only, picture in `lib/tripPicture.ts`, table `tour_trips`). The group never gets the first and last 200 m. Test: `node scripts/e2e-trip-map.mjs [dist|url] [pictures]` (pretend position); SQL test `tour_trips.test.sql`. Real GPS on a real phone is still to be tried.
- Release 7: SQL tests run on a throwaway local database (`npm run test:sql`, 5 s), never on the live one. `clean-up` (Edge Function, called daily by pg_cron) deletes what `stale_files()` lists. People search 120 an hour. Game comments can be reported. The data copy holds own chat messages (`lib/myMessages.ts`).
- Release 8: 1,400 looks at 50 pages, 7 widths, light and dark, English and Bangla. Fixed: last English words on Bangla pages ("Safe or Not?", notification tabs, ratings, distances, Spare Dash), old "credits" wording in the quiz, one heading level. `a11y-check.mjs` now visits 23 current pages (0 findings).
- After the releases (207c0b9, live): owner found the AI chat boring and "Going somewhere?" on Events a repeat of the Tickets and Hotels tabs. The card is gone. The chat is solid paper (not glass) with the painted wave, a marigold that opens with the voice and turns faster while thinking, and question cards with icon and section colour (`lib/starters.ts`). Opening is as smooth as before (measured old against new on a slowed phone: about 23 frames in 0.9 s both).
- Stories (5e6732c, live): the full-width "My story" banner shown when nobody had a story is gone; it is always a card. Cards are 31vw wide (112 to 132 px), 2.8 show on a phone, the row scrolls sideways. Test the row with 0 and 5 stories, not only with what is live.
- Photos and videos, iPhone first (33d3456, app live). Plan: `planning/plans/2026-12-24-original-media.md`. `lib/media.ts` makes a copy every browser shows (JPEG 2048 px, H.264 1080p made on the phone by mediabunny, loaded only when needed); `lib/dropPlace.ts` blanks the GPS place inside files; `FullMedia.tsx` is the full-screen view; stories start silent when an iPhone refuses sound; CVs open through `lib/openTab.ts`.
- Originals with HDR are ON (cfa8a0e, live): feed-scan deployed by the owner, migration 20270108090000 applied. Tested live: HEIC, HDR MOV and a 43 MB MOV are read by the AI and kept; the check takes 35 to 70 s with an original. Open: a real iPhone.
- AI pop-up, fifth version (1e51c23, live). The CSS versions looked cheap to the owner; the light is now `src/lib/aiWave.ts`: a WebGL2 shader redraws a picture of the page (`liquid-glass/dom-snapshot.ts`) bent, blurred and lit, after the owner's AirDrop recording, in 1.35 s (recording about 2.2). Loaded 1.2 s after the page and tried once unseen (`warm`); an earlier press waits up to 0.4 s for it. Maps, videos and iframes are holes in the picture: they stay real, with only the light on them. No WebGL2, or reduce motion: the chat opens without the light. View transitions are no longer used here.
- The chat (max 360 x 440 px, warm paper in light, plum in dark) is held by a small face, `Pal` in `Assistant.tsx`, drawn for this app: blinks, reads along while you type, sways while thinking, its mouth moves while it answers and with your voice. Questions are three cards in section colours.
- The AI no longer leaves the page after a question: `toldToOpen()` in `lib/voice.ts` decides. "open games" goes at once; a question gets its whole answer and an "Open ..." button.
- Edit profile has the profile photo (`components/PhotoPicker.tsx`, shared with Settings; it was only in Settings before). After a change, "Also post this update" (off by default) opens the normal post box filled in (`feed/SharePost.tsx`); Settings has "Post it too" after a new photo or new skills. Nothing is posted until Post is pressed. Tests: `e2e-ai-panel.mjs`, `e2e-profile-photo.mjs`.
- Post studio (06e96ff, live). Plan: `planning/plans/2026-12-24-post-studio.md`. Post looks (`feed/MediaLook.tsx`, `looks.css`, shapes in `lib/shapes.ts`), swipe view (`FullMedia.tsx`), story layouts drawn into one picture (`lib/collage.ts`, `CollageStage.tsx`), songs (table `songs`, `lib/song.ts`, `SongPicker.tsx`; the list is made by `scripts/songs.mjs`), both faces for a tag (`PairFace.tsx`), a place per photo. Setup guide for another PC: `docs/SETUP.md` (followed once in a fresh clone: install, build, 250 tests, SQL tests pass). Test: `scripts/e2e-studio.mjs`.
- Posting in the background (88be830, live): `lib/posting.ts` sends one after the other, `feed/PostingBar.tsx` is the card. Upload goes through our own XMLHttpRequest in `lib/feed.ts` because the Supabase client gives no progress. What is cut off is noted in localStorage (`hm-unfinished:<user>`) and removed or checked at the next start (`recover`). `lib/pwa.ts` waits with its reload while a dialog or the card is open. The + is always first in the stories. `.home-head` has a 16 px gap below (the phone-number card and admin notices were glued to it). Test: `scripts/e2e-posting.mjs [dist|url] [chrome|webkit]`. Checked live 24 Dec: a real post and a real story (removed again), check-site passed, wide-check 0 findings.
- Stories and sound (a3d7b4e, live). `Viewer` in `feed/Stories.tsx`: one clock (requestAnimationFrame) moves the line and goes on: a video by its own time, a photo by the time it was on the screen. `StoryStage.tsx`: always 9:16 (`.st-room` > `.st-stage` in `stories.css`), the rest is a tiny blurred copy of the picture; `extras.fit` = fill or whole. `extras.mute`: `withoutSound()` in `lib/media.ts` takes the sound out of the copy and the original on the phone (picture untouched, HDR stays); if that fails the post is not sent. A song on a story sets mute. A file can be ready before React listens: `StoryStage` looks at `readyState` once (the editor's preview was black). Test: `node scripts/e2e-story-view.mjs [dist|url]`, ONLY=view|send.
- Database (20270110090000, live): `hold_originals` / `settle_originals` for the faster check; others can only open files that are listed in a published post; `mute` and `fit` are kept.
- Songs (20270110090100, live, 397 in all): `scripts/songs-more.mjs` takes only a checked licence or an age that makes it free. Not taken: film songs, Nazrul (protected until 2036), Purrple Cat (their pages name two licences), unchecked Free Music Archive files. Raags are 4 to 15 minutes long: no sound bars for them (the whole file would be downloaded), and they start at a third.
- New page check: `node scripts/wide-check.mjs [dist|url]` (overlaps, gaps, cut text, past the edge, errors; 50 seconds). Shared browser helper: `scripts/lib/look.mjs`.

## What failed

- WebKit on this PC loads videos past `page.route`, so films made up in a test looked broken. `e2e-video-tools.mjs` with `ENGINE=webkit` serves the app and the films from one address of its own.
- Two test runs side by side wrote the same test film and damaged it: write under an own name, then rename.
- A tap gives the full-screen window the focus before the click: read "is the bar hidden" when the finger comes down.

- FIXED 25 Dec: posts with an original (every iPhone photo or video) stayed "being checked" since 24 Dec. `lock_scanned_post` also locked out the checker. Migration 20270111100000: only `hold_originals` and `settle_originals` pass, by a mark that exists during their own update. The SQL test had not started a check first, so it never saw the lock.
- `gemini-flash-latest` answers 429 (its free limit is used up) on every check seen on 25 Dec; the second model answers instead. It works, but costs 0.1 to 0.3 s each time.

- 25 Dec: posts from before this change have no small picture. They gain from the kept links, but the old video still loads about 1.7 MB before Play. Posting it again fixes it.
- 25 Dec: some scripts test the LIVE site when no target is given (e2e-home-back, e2e-profile-photo, e2e-private-chat, data-pdf-check, a11y-check, check-site). Say `dist` for the build on this PC. a11y-check takes an address only.

- Nothing is broken. Running several live checks at once gives false alarms (slow loading): run a live check alone. `npm run security`: the Gitleaks hit in dist is the public Supabase key (meant to be public); 4 moderate npm findings are in build tools only.
- kb-sync is WAITING again (62 chunks, 1 new: sound of a video): `npx supabase functions deploy kb-sync --no-verify-jwt --use-api --yes`, then `node scripts/kb-sync.mjs`.
- One browser run at 1440 dark failed once with two browsers open and passed five times after; the message was not caught.
- kb-sync DONE 24 Dec (61 chunks, 3 new); the live AI answers right about background posting, story layouts and songs.
- Browser tests: this PC has about 1.8 GB of memory free. Run one or two browsers at a time; more gives "Page crashed" (seen in check-site, 24 Dec), which is not an app fault.
- Wikimedia answers scripts with 429 (their robot policy): never fetch the songs by script. Tests use a made-up sound.
- A test from the build on this PC (`dist`) against the real check function ends with "Still being checked": the function only answers the live address. Test that part on the live site.
- wide-check reports "Chat settings + Back to chat settings" on event tabs at 768 px: false alarm, the open panel covers the chat. A script that holds a finger down must also lift it, or the app swallows its next tap (fixed in e2e-tour-chat). e2e-game-upload-ui timed out once and passed on the second run.
- Not confirmed: whether Cloudflare R2 asks for a card, and Umami's exact free limits. Check before using either.

## What comes next

- The owner tests 20 and 21 of `TOMORROWS_PROMPT.txt` on a real iPhone; fix what they find.
- wide-check's GAP on PC Home is no fault: `Windowed.tsx` empties posts far from the screen.

**27 Dec: Release 1 of the new plan, when the owner says start.** New migrations must be named `20270112...` or later. Older points:

Day closed 24 Dec. The owner's list with steps is in `planning/TOMORROWS_PROMPT.txt`; start there.

0. Owner: real iPhone: songs, layouts with two fingers, a post on mobile data with the app put away for a moment, a tag between two real handshakes.
1. Owner: free Umami account, then send the website id. Stop if it asks for a card. Then: address patterns only, CSP in `vercel.json`, new Privacy and Cookies text.
2. **Ask the owner: stay on Vercel or move to Cloudflare?** Vercel's free plan is for non-commercial use only.
3. Owner: real phones (AI panel, recorded trip outdoors with the screen off, private chat, calls, push), real admin emails, a native Bangla reader, HawkScan key (optional).
