# Haatmilao, owner's list of 27 Dec 2026: communities, real notifications, private events, any-length video, tuition, robustness

## Context

The owner gave 7 main wishes plus a numbered list of 33 (1-34, there is no 5) on 27 Dec. **Plan only. Building starts when the owner says so or pastes the start prompt.** Everything must stay free and safe.

**Approval of this plan allows Step 0 only (notes). No app code, no database change, no deploy.**

### What the code shows today (found while planning)

| Finding | Where | Effect |
|---|---|---|
| Pushes are sent only after a chat message (`sendPendingPushes` is called in `TourChat` and `ForwardSheet` only) | `src/lib/push.ts`, `supabase/functions/push` | Comments, join requests, approvals, handshakes never reach the device |
| The push icon points to `icon-192-v3.png`, which does not exist (v4 and v5 do) | `public/push-sw.js` | Notifications without a proper icon |
| `pushed_at` is stamped before sending | `functions/push` | A failed push is lost for good |
| Signing out keeps the device subscribed; the next person on that phone cannot take it over (`ignoreDuplicates`) | `push.ts`, `Settings.tsx:122`, `SettingsParts.tsx:320` | Privacy leak on shared phones |
| Bounce was switched off on 25 Dec so the bars stand still | `src/index.css` near line 992 | Point 3 |
| `BackButton` calls `navigate(-1)` | `src/components/ui.tsx:209` | Point 16 |
| `feed_posts.circle_id` is NOT NULL and `create_*` needs membership | migration 20261228090000 | "All communities" needs a post without a community |
| Joining by code goes straight in; asking exists only from a post | `join_tour`, `request_tour_join`, `JoinRequests.tsx` | Base for private events |
| The AI check sends files inline, 14 MB at most, and must finish in 150 s | `functions/feed-scan` | Long videos would stay "being checked" for ever |
| Migration names already run to `20270111100000` | `supabase/migrations` | **New files must be named `20270112...` or later** |

### Decisions

| Topic | Decision |
|---|---|
| Videos (owner, 27 Dec) | The untouched original is always kept, any length. Free wall: 1 GB of files in all, 50 MB per file |
| Private event, while waiting (owner, 27 Dec) | Only name, type, date and admin's name |
| Feed tabs | **Handshakes, Following, Public**. Public opens first |
| AI check | Stays for photos, videos and stories (earlier decision) |
| Read replicas, database auto scaling | Cannot be had for free. Nothing is faked: free substitutes, and a note saying when to pay |

## Step 0: after approval (notes only)

1. Copy this plan to `planning/plans/2026-12-27-communities-push-private-events.md` with tick boxes.
2. Put the start prompt (end of this file) on top of `planning/TOMORROWS_PROMPT.txt`; keep the owner's open to-dos below it.
3. Update `HANDOFF.md`, `STATUS.md`, `ROADMAP.md`, the decisions log in `PROJECT_DETAILS.md`. Never write a password in any of them.
4. Pull, commit, push the planning files only. Stop.

## How every release is done

`git pull` → failing test first for logic and SQL → build → `npm run build`, `npm test`, `npm run test:sql` → look at 375, 414, 768, 1280, 1440, 1920 px, light, dark, Bangla → deploy → live check, one browser at a time → commit, pull, push → notes. New words go in `bn.ts`; help text in `supabase/kb/*.md`, then kb-sync. Deploy order: functions that understand both old and new data, then database, then website. Old cached copies of the app must keep working, so old function signatures and feed scopes stay. Reuse what is named here; no new package unless stated.

## Release 1: feel of the app (main 3, 5; list 12, 16)

- [x] **Elastic pages, fixed bars.** New `src/lib/elastic.ts`, used once in `AppShell` on a wrapper inside `<main>`: at the top or bottom edge a pull moves the content with `rubberBand()` (exists in `liquid-glass/engine.ts:711`; move it to a small shared file so the glass engine is not loaded) and springs back. Bars are outside the wrapper and never move. The transform exists only during the pull; a fast scroll that reaches an end gives a small spring too. A transform moves every `fixed` child, so portal `.pull` (`PullRefresh.tsx:81`), keep `DeskBar` and `SectionTabs` outside the wrapper, and portal or skip `Poll.tsx:69`, `GamePlay.tsx:190`, `Stay.tsx:104`. One gesture with `PullRefresh`: on Home the same pull moves the content and shows the hands. Not in chats, maps, dialogs, sideways rows. Reduced motion: smaller, no spring.
- [x] **Back goes one level up.** `BackButton` goes to the parent, not to the last page. Extend `parentOf()` in `navItems.ts`: settings topic → Settings → Home; game edit → that game → Games; notifications, people, wallet, history → Home. Pages that belong to no section (`/u/:id`, `/feed/:id`, `/tag/:tag`) go back to the page they were opened from, else Home; `/post/:id` goes to Help. If the parent is already in this visit's history, go back to it (`navigate(-n)`, a small list in sessionStorage by `history.state.idx`); if not, open it with `replace`, so the phone's own back gesture never returns to the child. `replace` also for tabs inside a page and topic-to-topic on PC, never for the bottom bar. Tests in `tests/nav.test.ts`, including no ping-pong between two pages.
- [x] **Stories show their age** next to the name in `Viewer` (`Stories.tsx`) with `timeAgo`, refreshed each minute.
- [x] **Every press is felt.** One rule in `index.css` for button, link and `role=button`: 1 px press and tint within 100 ms; `navigator.vibrate(8)` for main buttons where the phone has it (iPhone browsers do not). Buttons that wait show `busy`.

## Release 2: real notifications and the job queue (main 7; list 25, 27, 28, 30)

- [x] **Queue.** Table `jobs` (kind, payload, tries, run_after, leased_until, last_error, dead_at), functions `take_jobs` (`for update skip locked`), `finish_job`, `fail_job`. Retry after 1, 2, 4, 8, 16 min with a random part; after 5 tries `dead_at` is set: that is the **dead-letter queue**, shown in Admin → Inbox with Retry and Delete.
- [x] **Worker.** Edge Function `worker`, called through pg_net when a job is added and by pg_cron each minute only if a job is due. At most 10 jobs at once (**backpressure**), takes nothing new after 100 s and gives unfinished jobs back (**graceful shutdown**, limit is 150 s; also on `beforeunload`). Expired leases return by themselves. Callable only with a random secret that the database makes itself and the worker compares through a service-only function: never in git.
- [x] **Every notification reaches the device.** A trigger on `notifications` only inserts a `push` job, so no screen has to remember it. The wake-up call and the timer sit in a migration of their own (`scripts/sql-tests.mjs:35` skips that one: PGlite has no pg_net or pg_cron), and an error there is caught, so it can never undo a comment or a join. The old `push` function only wakes the worker from now on, so nothing is sent twice. Each device is marked sent after success.
- [x] **New reasons:** help offered, accepted, finished; application and tuition answers; game approved or turned down; handshake and follow accepted; join approved or declined; event starts tomorrow and in 1 hour; comment reply; missed call. Likes are grouped, at most one per post per hour. Blocked people never trigger one.
- [x] **Devices.** `save_push_device` (database function) moves a device to whoever is signed in. One shared `signOutHere()` for all four sign-out places (also `Suspended.tsx:112`, `EmailCodeGate.tsx:39`) removes the device before the session ends. The app saves the current subscription again at each start, because the service worker has no session. Fix the icon, add a one-colour badge, number on the app icon (`setAppBadge`).
- [x] **Settings → Notifications:** switch per kind, "Send me a test", and why it is off. iPhone: a short picture guide for "Add to Home Screen" (needed from iOS 16.4; a Safari tab can never receive them). Ask for permission after a first useful action, never on opening.
- [x] Locked chats: the push says who wrote, never what.

## Release 3: communities everywhere (main 1)

- [x] **Chooser** (`CommunitySwitcher.tsx`): first row **All communities**, then mine. In `useSession`: `view: 'all' | id` is what is chosen; `circle` stays "the one to use where one is needed", so the screens that read it keep working.
- [x] **Default when one is needed:** `my_top_community()` counts my posts, help, games and listings of the last 60 days. No activity yet: `ai-task` gets a new job `pick_community` (my skills and bio against the names of my communities, kept 7 days), labelled "Suggested by Haatmilao AI"; if the AI is away, the biggest one.
- [x] **New `NeedCommunity` row** on Help, Ask, Games, leaderboards, spare minutes when All is chosen: "For: AIUB Campus, change". The choice there does not change the main chooser.
- [x] **Feed** (`Feed.tsx`, `feed_page`, `stories_list`): tabs Handshakes, Following, Public; each is limited to the chosen community, or not limited with All. Following no longer includes handshakes. Public in a community = every post there I may see; in All = every post I may see. `can_see_post` stays the only gate, so community-only posts never leak. Stories follow the same choice; `stories_list` loses its own membership line, otherwise a public story without a community stays hidden.
- [x] **Jobs, To-let, Games:** the chooser replaces their `CommunityChips`. **Events:** my own events always show; "Happening in <community>" comes with Release 5.
- [x] **Who can see it.** One shared part `AudiencePick.tsx` for `Composer` and `StoryEditor`, asked before every post and story, last choice preselected: Public, My community (which one, if several), Handshakes only, Only me (new for stories). A post keeps the chosen community whatever its audience, so it shows in that community's tabs; `circle_id` is null only when All is chosen, and never for "My community" (check constraint). Go through every use of `feed_posts.circle_id`, among them community admin reports, delete circle, game rules in feed-scan, `addMyPost`.
- [x] SQL tests: a non-member sees nothing community-only in any tab, in All, by link, in stories; blocked and private accounts; old scopes still answer.

## Release 4: any video, untouched (main 2; list 21)

- [ ] **First the old rules that delete originals** (migration 20270108090000): the daily clean-up that removes the oldest above 500 MB together, and the refusal at 700 MB (`original_fits`). feed-scan also deletes an original the AI could not read (`index.ts:286`): that becomes a retry through the queue; a post is never shown with an unread original. If an original is refused, the author is told. Files of ended stories may still be cleaned.
- [ ] Remove the 30 s limit (`feed.ts`, `media.ts`), 15 s for stories, the "cannot make that video smaller" error, 25 MB for original photos, 60 MB per post. If this phone cannot make a copy, the original goes up alone.
- [ ] **Pieces.** An original over 48 MB is cut with mediabunny at key frames into parts without re-encoding: picture and sound data stay as filmed; only the place is removed. New field `parts` in the media item. All places that must know it: `attach_feed_media` (drops unknown fields), the storage rules for adding and for reading, the 30-file limit, `hold_originals` and `settle_originals` (or unchecked parts become visible), `mediaPaths` (deleting), clean-up, feed-scan. SQL test for each. Work part by part so a phone never holds the whole video in memory. A new `PartsPlayer` plays them as one, with one time line, in feed, full screen and stories. A single stretch without a key frame above 48 MB is re-cut only there.
- [ ] **What is played.** A 1080p copy, also in parts, is made when the phone can, because many Android and Windows browsers cannot open iPhone HEVC. The feed plays the copy; full screen plays the original. No copy and not playable: a clear line and a Download button.
- [ ] **Going on after a break:** a retry keeps the post id and the finished parts (today `createPost` deletes everything and starts again). This works while the app stays open; after closing it, the person picks the file again.
- [ ] **AI check through the queue.** Files over 14 MB go through Gemini's file store (`lend()` exists), at most 10 videos per request, at low resolution; long videos in several jobs, and the post goes up when all are fine. While waiting the author sees "Being checked" and can go on using the app.
- [ ] **Server checks files** (list 21): real type by first bytes, size, name and number, for `feed-media`, `listing-photos`, `cvs`, `avatars`; not possible for locked chat files.
- [ ] **The free wall.** `storage_room()` counts all files. Under 100 MB left: new files are refused with "Storage is full" and admins get a notification at 70, 85 and 95 %. Admin panel shows room used and the biggest posts, with delete. Without this guard Supabase could restrict the whole project.
- [ ] Spike first (half a day): cut and join a real HEVC HDR MOV in WebKit and Chrome. If the joint is audible or jumps, use a short overlap, write it down and go on.

## Release 5: share what you made, private events (main 4, 6)

- [ ] **`ShareAfter.tsx`:** after a request for help, event, game, job, to-let or a finished trip (tuition joins in Release 6): "Share it?" with Post, Story, Not now. Games wait for admin approval, so their pop-up comes with the approval notification. The same Share button stays on each page for later.
- [ ] It opens `Composer` or `StoryEditor` filled in. Stories need a picture: draw a card in the section's colour (canvas, like `tripPicture.ts`), or the item's own photo.
- [ ] **Buttons in posts and stories:** extend `EventKind` with `help`, `job`, `to_let`, `tuition` (`extras.ts`, `PostExtras.tsx`, `set_post_extras`, `post_social`): I can help, Join, Play, Apply, See the room, Contact. The database takes title and state from the real row, so a card cannot lie; a closed item says "Closed" and has no button. Sharing never shows an exact address. A help request shared beyond its community opens only what the viewer may see.
- [ ] **Private events:** `tours.needs_approval` with a switch in New event and event settings. New `join_event(code or post)` answers `joined` or `asked`; `join_tour` keeps working for open events and refuses private ones with a clear message. **Events that exist today do not open up:** joining them from a post keeps asking until the admin chooses Open, and their codes work as before (so the setting has three states: old, open, private). Open event: the button in a post joins at once. Private: from post, story, link or code → "Waiting for approval", can be withdrawn. Admin and moderators get a notification with Approve and Decline (`JoinRequests.tsx`); the person gets the answer as a notification and push. After a decline: ask again after 24 hours, 3 times at most; so declined requests are kept with time and count (today the row is deleted), and the old `request_tour_join` uses the same check.
- [ ] "Happening in <community>" on Events lists Open events (`tours.circle_id`, new, optional) through a function of its own that never returns the invite code.
- [ ] `tour_preview` for private events gives name, type, date, admin's first name only: no destination, no member count, and no place on the card in a post or story. The link's chat secret waits on the phone until approval; the locked keys are never handed out before membership. Switching to private keeps the members.

## Release 6: tuition and stories people want to post (list 31, 32)

- [ ] **Tuition** is a third tab in Jobs (`Opportunities.tsx`): "Tutor wanted" and "I can teach". Kind `tuition` in `listings` with `side`, class, subjects, medium (Bangla, English version, English medium, Madrasa), area or online, days a week, pay per month, tutor preferred (anyone, female, male). Filters for class, subject, area, pay. Contact through the private enquiry chat that to-let has. Safety lines: meet first in a public place, never pay in advance; no child's name or exact address. Add to Create, search, AI knowledge.
- [ ] **Two fingers** on stickers, words, tags, song and event cards: pinch for size, turn for angle, one finger moves (`StoryStage.tsx`; new `r` in `Overlay`, checked in `valid_overlays`). Small things get a touch area of 44 px. The - and + buttons and keys stay; add turn buttons. Lines appear at the middle, and a bin to drop into.
- [ ] **More to do:** 12 more own animated stickers, emoji, 5 word styles, a pen, **poll**, **question box**, **countdown** to an event, "Prompt of the day" (from a fixed list) and a 7-day story streak. feed-scan reads all new words (poll text and options, question, countdown title), and is deployed before the database accepts them; answers of others go through the words check. Phone GIFs: only if the phone can turn them into a short video, because the AI cannot read GIF. No GIF service: Tenor is shut and GIPHY charges (noted 16 Dec).

## Release 7: speed and staying up (list 7-11, 25, 29)

- [ ] **`src/lib/net.ts`**, given to `createClient` as `global.fetch`: same read already on its way → shared (**no duplicates**); at most 6 at once; reads retried 3 times with growing, random waits and `Retry-After`. Writes are never repeated by themselves. "Reads" are GET plus a named list of read-only functions (feed, stories and chats are POST calls). Sign-in, file and Edge Function calls pass through untouched. Shared answers are cloned, and one caller stopping does not stop the others. The Supabase client already retries some reads: switch that off or leave it to it, not both.
- [ ] Double taps cannot post twice: `busy` guards, and a `client_key` (unique) on create functions.
- [ ] **Parallel:** find calls that wait for each other without need (Home, Tour, Profile, Opportunity) and use `Promise.all`; measure before and after.
- [ ] **Browser caching:** first take `/assets/` out of the catch-all rewrite in `vercel.json` (today a missing file answers with the start page, which could then be kept for a year as a script); then app files with a hash get one year `immutable` in `vercel.json`; the last feed, profile and lists are shown at once from the device and then refreshed. Per person, cleared at sign-out, never private chats.
- [ ] **Virtual lists:** one part `Windowed.tsx` keeps about 3 screens of cards and leaves measured empty space for the rest: feed, comments, notifications, people, listings, games, chat. Keep focus, screen-reader order, scroll place, a playing video.
- [ ] **Errors with Try again:** one `LoadFailed` part instead of a bare `Notice` or an endless spinner on every page that loads; offline line; after 15 s of waiting for a list, Try again appears.
- [ ] **Error boundaries** around each page and each card, map, story and chat, so bars and other posts stay (`ErrorBoundary.tsx` exists for the whole app).

## Release 8: one look (list 1-4, 6, 13-15)

- [ ] Shared tokens in `src/index.css` for space (8, 16, 24, 32, 48; 4 only inside small parts), type (13, 15, 17, 20, 24, 30), radius, shadow, layers and time. Replace loose sizes page by page. New `scripts/design-check.mjs` lists what is outside; it must reach 0 or a short, explained list. Write the change into `DESIGN_GUIDE.md` (it says 4 px today).
- [ ] One main thing per screen: title, one main button, the rest quieter. Run `/unslop` on every changed screen.
- [ ] Glass only on bars, menus and sheets, clear, never misty; soft light behind it only on Home and stories. No glow, no purple.
- [ ] Sunlight: main text 7:1, small text 4.5:1 at least, icons and borders 3:1, both themes; `contrast-check.mjs` checks these.
- [ ] Keyboard: everything reachable, visible focus, skip link, arrows in tabs and menus, Escape closes and gives focus back, no traps; a script tabs through all pages.

## Release 9: safety and running it (list 17-20, 22-24, 26, 33, 34)

| Asked | State today | What is done |
|---|---|---|
| [ ] 17 CSRF | Sign-in is a token in a header, not a cookie, so the classic attack does not work | Functions refuse a foreign `Origin` outright and accept only JSON; test |
| [ ] 18 CSP | Live and strict for scripts | Split styles into element and attribute rules if nothing breaks; add COOP; test on every page |
| [ ] 19 Server checks | Most functions check | List every function and table that a signed-in person can write; add missing limits; a test fails when a new one has none |
| [ ] 20 Refresh tokens | Supabase changes them at every use | Owner confirms the switch and 10 s reuse in the dashboard; steps in the to-do list |
| [ ] 22 Reset links | Supabase links work once | Life 1 hour at most; sign out other devices after a new password. No test emails on live: the owner tries one |
| [ ] 23 Auto scaling | Vercel and Edge Functions grow by themselves; the free database does not | Indexes from `explain`, paging by date, short caches; `docs/SCALING.md` says at which numbers to pay |
| [ ] 24 Read replicas | Paid plans only | Not built. Same page explains the free substitutes |
| [ ] 26 Partitions | Tables are small, no gain today | `ai_requests` by month (nothing points to it). Parts live in a private schema with row rules on and no grants, because rules on the parent do not protect them; one default part so an insert never fails; key becomes `(id, created_at)`; compare row counts before the swap. `feed_posts` not, because reactions and comments point to it. `docs/SCALING.md` says when others follow |
| [ ] 33 Uptime | None | `/api/health` checks website and database; UptimeRobot free app pushes to the phone (5 min checks, no paid phone calls). It also keeps Supabase from pausing after 7 idle days. Owner makes the account; stop if it asks for a card |
| [ ] 34 Migrations | Versioned, 70+ files | Test for names and order; compare with the live list before every push |

Then `npm run security`. HawkScan needs the owner's key; without it, say so.

## Release 10: first draft, critic, second pass

1. [ ] A fresh subagent that has not seen the work judges the live app and the code as a picky expert: every point of the list, 375 and 1440 px, both themes, Bangla, keyboard, slow network, privacy.
2. [ ] Fix everything serious, then one more full pass over all pages by myself and a second look by the critic.
3. [ ] Final message: what is done, and an honest list of **what could not be checked**.

## Also waiting from before

Admin sign-in: given to the owner in chat only, never in a file. All demo accounts share that password, so real admin emails replace it before the app opens to the public.

Real iPhone test, handshake tag, second-phone calls, trip outdoors, Umami id, real admin emails, Bangla reader, HawkScan key, the remark "Vercel is for non-commercial use, decide before ads or fees". `gemini-flash-latest` is often at its free limit: with longer videos watch it and try the second model first. `scripts/story-live-check.mjs` is untracked: look at it, keep or remove.

## Verification, end to end

- `npm run build`, `npm run lint`, `npm test`, `npm run test:sql`, `scripts/{wide-check,a11y-check,check-site,contrast-check,design-check}.mjs`.
- Existing: `e2e-posting`, `e2e-story-view`, `e2e-studio`, `e2e-feed-look`, `e2e-event-menu`, `e2e-tours`, `e2e-opportunities`, `e2e-home-back`.
- New: `e2e-communities` (All and one community, two people), `e2e-push` (real subscription in Chrome, failed push ends in the dead-letter list), `e2e-private-event` (ask, wait, approve, decline, code, post, story), `e2e-long-video` (3 minutes, over 50 MB, cut line in the middle), `e2e-share` (every kind and its button).
- Test posts and files are deleted afterwards. No codes or emails on live. Two browsers at most.
- Only real phones can show: iPhone push, bounce, pinch, HEVC playback, vibration.

## Start prompt (goes on top of TOMORROWS_PROMPT.txt)

```
=== START PROMPT: do everything planned on 27 Dec 2026 (paste this to start) ===
Do everything in planning/plans/2026-12-27-communities-push-private-events.md now, Releases 1 to 10 in order, without asking in between.
First: read CLAUDE.md, planning/HANDOFF.md, the top of planning/STATUS.md and that plan. git pull.
Rules: 100% free, stop if something wants a card. Test first for logic and SQL. New migrations are named 20270112... or later.
Each release: build, tests, 375/414/768/1280/1440/1920 px in light, dark and Bangla, deploy (functions, database, website), check live, commit, pull, push, update the notes.
You may deploy and push. If a deploy is refused, write down the command, go on with what does not need it, and tell me.
No emails or codes on the live project. Two test browsers at most. Never write a password into a file that git keeps.
Then do what is left from before: the owner's list below, as far as it does not need me.
When you think you are done, treat it as a first draft: a fresh subagent criticises it like a picky expert, then you do another full pass.
At the end tell me what you could not check.
=== END OF START PROMPT ===
```
