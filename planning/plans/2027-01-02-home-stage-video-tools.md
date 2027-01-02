# Two releases: A. new top of Home (phones), B. videos, full screen and saved posts (every device)

Each release is checked and published on its own, A first.

# Release A: new top of Home (phones only)

## Context

The owner finds the top of Home (green box with greeting and 7 round badges) no longer good enough. Wanted:
- a clear separation between the top and the stories/feed, like the pink city picture with the rounded white sheet
- better greeting words and the temperature where the person is
- one picture per section that changes by itself or by swiping, folding like cloth as in the WhatsApp video

Owner's choices (2 Jan 2027): phones only; picture plus small icon row; a custom, hand-made panel for each section; greeting plus a line per section; real position for the temperature; layered Dhaka scenes.

**PC and tablets (768 px and up) keep today's `HomeHead` unchanged.**

## What people see

```
┌──────────────────────────────┐
│ [≡  community   search bell AI] │  the same glass bar, over the picture
│ Good afternoon, Arnob   24° Dhaka│
│ Someone near you could use a hand│  the line changes with the picture
│      layered Dhaka scene         │
│   ╔═ rickshaw plate ═╗           │  the section's own panel:
│   ║ Help      Open → ║           │  name and Open
│   ╚══════════════════╝           │
│  ◉  ○  ○  ○  ○  ○  ○      ❚❚    │  7 small icons and pause
╭──────────────────────────────╮
│ stories, feed ...  (solid sheet, rounded top, 24 px) 
```

| Section | Scene | Panel (real things from Dhaka, not app cards) |
|---|---|---|
| Help | street with rickshaws | painted rickshaw back plate |
| Games | fairground, Ferris wheel | torn fair ticket |
| Events | hills, bus on the road | bus destination board |
| Jobs | office towers | ID card on a lanyard |
| To-let | homes with balconies | hanging tin "To-let" sign |
| AI | river and stars | lit shop sign |
| Points | evening market | paper price tag on a string |

- **Fold:** about 12 upright pleats. The old picture narrows and darkens in each pleat while the new one opens, running across in about 0.9 s. With a finger it follows the finger, both directions, and springs back if let go early.
- **By itself:** every 7 s. It waits while touched, off the screen, in a hidden tab, or with a window open. A choice by hand gives 15 s of rest. The pause button stays remembered on the device.
- **Icons:** a tap folds to that section; Open goes there (AI opens its panel through `openAssistant`).
- **Reduced motion:** a short fade, and no changing by itself.
- **Design rules kept:** no purple, pills, glow, emoji, em dashes or fake numbers. The sky behind the glass bar is light in light mode and dark in dark mode, so the bar stays clear and readable.

## How it is built (no new packages, all free)

1. **`src/components/stage/scenes.ts`** (new): the 7 scenes as SVG text, with a day and a night palette based on the `.sec-*` colours in `src/index.css`. The panel's shape is part of the picture, so it folds too.
2. **`src/lib/fold.ts`** (new): pure maths for each pleat (progress to widths, shade, edge), plus the drawing on one 2D canvas. Scenes are turned into pictures once through `data:` addresses (already allowed by the CSP). Only the current and next scenes are prepared, and it draws only while folding.
3. **`src/components/HomeStage.tsx` + `stage.css`** (new): greeting, line, temperature, panel words, icon row, swipe, timer. Words are normal text above the picture (Bangla, screen readers) and fade during the fold. Uses `PARTS` from `navItems.ts`.
   - `touch-action: pan-y`, and the canvas takes no touches: `pullBlocked` in `lib/elastic.ts` stops pull to refresh on a canvas.
   - Sky colour continues above the picture, so the page bounce shows no gap.
   - Full width without sideways scroll, also at 480 to 767 px.
4. **`src/pages/Dashboard.tsx`**: below 768 px `HomeStage`, then notices, details card and `Feed` inside `.home-sheet` (solid page colour, 24 px top corners, overlaps the picture). Otherwise as today. `greeting()` stays; the community name goes, because the bar already shows it.
5. **Temperature**
   - **`api/weather.ts`** (new, same pattern as `api/prices.ts`): checks the numbers, asks MET Norway, answers with the next hours, cached for 3 hours as they require. The phone picks the current hour.
   - **Why MET Norway:** free, no key or card, and I found no ban on commercial use. Open-Meteo's free plan is only for non-commercial use, a problem if ads or fees ever come.
   - **`src/lib/weather.ts`** (new): position rounded to 1 decimal (about 11 km) before it leaves the phone; never saved in the database. Town name from our own `loadPlaces()` and `distanceM()`, so no map service is asked. Result kept on the device for an hour (`lib/kept.ts`).
   - **Permission:** already allowed: real position at once. Not yet: the profile city's temperature (or Dhaka), and a tap on it asks. Never asked on opening the app. No answer from the service: the temperature is left out.
   - Do not use `hooks/useLocation.ts`: it saves positions.
6. **Words:** Bangla for all new text in `lib/bn.ts`; Location reason in `PermissionsSheet.tsx`; a line and the MET Norway credit in `Privacy.tsx`; `supabase/kb/features.md`, then `npm run kb`.

## Order

1. Fold, layout and two scenes (Help, To-let). Look at screenshots and fix the style before drawing the rest.
2. The other five scenes and panels, dark mode.
3. Temperature, texts, Bangla.
4. Run `/unslop`, all checks, then publish: deploy, commit, pull, push (standing OK), and `kb-sync`.
5. Update HANDOFF, STATUS, ROADMAP, TOMORROWS_PROMPT, DESIGN_GUIDE and the decisions log (location is now used for the temperature only; "helpers nearby" stays off). Save this plan in `planning/plans/2027-01-02-home-stage.md`.

## Checks

- `tests/fold.test.ts`: at 0 only the old picture, at 1 only the new, pleats always fill the width, both directions.
- `tests/weather.test.ts`: right hour picked, rounding, bad numbers refused, broken answers give nothing.
- `node scripts/e2e-home-stage.mjs [dist|url]` (new): changes by itself, pause, swipe and half swipe, icon tap, Open for all 7, no sideways scroll, pull to refresh still works, location allowed and refused, reduced motion, PC still shows the old top. The weather answer is made up on `dist` and real on live.
- Screenshots at 375 and 414 px, light and dark, English and Bangla; frame times during the fold on a slowed phone.
- `npm run build`, `npm test`, `npm run lint`, `design-check`, `contrast-check`, `e2e-feel`, `e2e-keyboard`, `bounce-check`. One browser at a time.
- Not possible here: a real phone. The owner looks at that.

# Release B: videos, full screen, saved posts (every device)

## Context

The owner also wants (2 Jan): hold the side of a video for 2x speed; options on every full-screen post (copy, save, message, share, speed 0.15x to 3x); a Saved posts place in Settings and Profile; no quality loss and no limit on length or size of posts; a small length limit for stories. Chosen: stories 90 seconds per video; posts up to 30 files of any kind and 20,000 letters.

Already there: videos of any length and size go up untouched, cut into parts without re-encoding (`lib/videoParts.ts`), and full screen shows the original.

## What people get

- **Hold for 2x:** hold the left or right third of a playing video, with finger or mouse. A small "2x" shows; letting go returns to the speed before. Works in the feed, full screen and video stories. In stories the middle still pauses, and photo stories pause everywhere, as now.
- **Full screen:** a bar with Save, Message, Share, Copy and (videos only) Speed. It hides while a video plays and returns with a tap.
  - Speed: 0.15, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3. It stays for that viewing and starts at 1 next time.
  - Copy: the link, or the words if the post has any.
  - Message: pick one of my chats; the post's link is sent there, locked like every message.
  - Posts only the author can see have no Message, Share or Copy link, as with Share today.
- **Words-only posts** have no full screen, so Save, Message and Copy are also in the "..." menu of every post.
- **Saved posts:** a row in Settings and a button on my own profile open `/saved`. Only I see what I saved. A post that is deleted, or that I may no longer see, disappears from it.
- **Stories:** a video over 90 seconds opens a strip to choose which 90 seconds go in. It is cut without re-encoding, so the start moves to the nearest clean point.

## How it is built

1. **One player:** `feed/PartsPlayer.tsx` also plays single files (length read from the file) and replaces the browser's own controls in `FullMedia.tsx` and `MediaLook.tsx`, because those swallow a long press. It sets the speed on both of its video elements, so it survives the change of part. It gains a button for the phone's or PC's own full screen where possible.
2. **`src/hooks/useHoldSpeed.ts`** (new): 350 ms hold, cancelled by 10 px of movement so swiping still works, swallows the tap when let go, blocks the phone's long-press menu. Used by the player and `StoryStage.tsx` / `Stories.tsx`.
3. **`feed/PostTools.tsx`** (new): the actions, shared by `FullMedia` and `PostCard`. `share()` moves there from `PostCard`. Message reuses the sending part of `tour/ForwardSheet.tsx`.
4. **Database**, one migration `20270117090000_saved_posts_limits.sql`:
   - `saved_posts` (person, post, when): own rows only, `at_most` limit, `service_role` grant, goes with the post or account. It is included in the data download.
   - `feed_page` gets the scope `saved`, ordered and paged by the time of saving, still through `can_see_post`.
   - 30 files and 20,000 letters in `attach_feed_media`, `create`/`edit_feed_post`, the table's check and file counts. File names allow two digits (today one digit, so 10 files is the hard end); every storage rule that reads names is changed with them.
5. **App limits:** `MAX_FILES`, `MAX_VIDEOS`, the counters in `Composer`/`EditPost`. Long words fold behind "Show more".
6. **AI check:** `_shared/postCheck.ts`, `feed-scan` and `worker` read many files in several rounds, and all 20,000 letters. Nothing goes up unread. A post with many files takes longer, and the person is told.
7. **Photos:** originals up to 49 MB stay untouched as now. A larger one is saved at its full width and height in high quality, not shrunk to 2048 px.
8. **Story trim:** `StoryEditor.tsx` with a start point for `originalParts`. The 90 seconds are checked in the app; the database refuses a longer length given by the app.

## Checks for B

- Unit: hold logic, speed list, story cut (length, nearest clean start), limits. SQL: saved posts are private, blocked and deleted posts vanish, 30 files pass and 31 fail, old posts still open (`npm run test:sql`, with `uploads.test.sql`).
- `node scripts/e2e-video-tools.mjs [dist|url]` (new), phone and PC, Chrome and WebKit: hold gives 2x and returns, a swipe does not trigger it, each speed, speed across two parts, every action, save and unsave, `/saved`, 90-second cut.
- Again: `e2e-long-video`, `e2e-story-view`, `e2e-story-fun`, `e2e-full-media`, `e2e-posting`, `e2e-edit-photos`, `e2e-blur-swipe`, `e2e-private-chat`, `e2e-keyboard`.
- Order of publishing: migration, functions, then website, so an open older app keeps working. Same texts, Bangla, AI knowledge and planning files as in A.

# Free and safe (both releases)

**Free**
- No new package, account, key, card or paid plan. Pictures and panels are drawn by us, so there are no licences to pay or break.
- Weather: MET Norway, free and without a key, with its credit shown. Answers are shared and cached for 3 hours, so many people cause few requests.
- Everything else runs on what we have: Supabase Free, Vercel Hobby, the free AI limits. If a step turns out to need money, I stop and tell the owner.
- Raised post limits must not use up the free plan: the existing stop before 1 GB stays, feeds keep loading the small copies first, and the hourly and daily limits per person stay. The AI check of many files waits in the queue when the free daily limit is used up.

**Safe**
- Position: asked only after a tap, rounded to about 11 km on the phone, never stored in our database, never shown to others, not sent with a name or account. Saying no changes nothing else in the app.
- `api/weather.ts` takes only two numbers inside valid ranges and calls one fixed address, so it cannot be used to reach other sites. It has a time limit, and errors say nothing about the server.
- The page's security rules (CSP) are not loosened.
- Saved posts: row rules in the database, so only the owner of the list can read or change it. The author is not told. Private, blocked, deleted and blurred posts keep their protection, also in `/saved`, full screen and shared links.
- Message sends only the link; whoever opens it still needs the right to see the post.
- The AI check still sees every file and word before anyone else does; 30 files and 20,000 letters change nothing about that.
- The migration only adds and widens: no existing post, file or message is changed or deleted. It is tried on the throwaway local database first (`npm run test:sql`, `npm run migrations`).
- Before publishing each release: `npm run security`, a security review of the changed code, and the SQL tests for who may see what.

## Please know before approving

- MET Norway requires every app to say who it is. Our server would send `Haatmilao/1.0` and the public website address, never anything about a person.
- The rounded position passes through our own server to MET Norway.
- **"No limit" still ends at the free plan:** 1 GB for all files together and about 5 GB of downloads a month. Near the 1 GB wall the app refuses new files with a clear message. Only a paid plan changes that, so it stays.
- At 0.15x and 3x some browsers play no sound; the picture still runs. Real iPhones need a check by the owner.
