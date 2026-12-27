# Haatmilao: new look, Bangla, Events, and private chat

## Context

The owner sent 10 points. The app works, but light mode looks white and plain, the laptop welcome page differs from the phone one, "Tours" is too narrow (people also plan parties and study projects), and people who shook hands can't message each other.

**Decided by the owner (22 Dec):** section name **Events** · **rickshaw art** colours · a **recovery code** for chat history · **look first: Home and every page**, then Events, then private chat. All of it runs back to back: I build, test, push, deploy and start the next part without waiting for the owner.

**Fixed rules:** 100% free, no new paid service. New code comes only from the free liquid-glass kit and one free Bangla font. No purple, no misty glass, no em dashes, no team names. No sign-ups or email codes on the live project. The railway link and similar sites stay plain links.

**What makes this smaller than it sounds:** the group chat already has encrypted messages, files, voice notes, pins, replies, polls and calls (`src/lib/e2ee.ts`, `src/lib/call.ts`, `src/components/tour/*`). It all hangs on the tables `tours` / `tour_members`. Party and study groups and private chats become new **types** of that same group, so there is one chat to maintain. The table names stay; only the words and addresses people see change.

---

## Release 1: colours, welcome page, Home, Bangla switch, glass, quick wins (points 1, 2, 3, 4, 5, 8, part of 10, and the later wishes)

**1. Colours** (`src/index.css`: `@theme`, the dark block and `[data-scope='light']`, kept in step)
- Light: warm cream page, peacock teal main, marigold, coral red, leaf green. Dark: night blue with the same bright colours. Exact values are settled by the contrast check (WCAG AA).
- One colour per section, as tokens: Help coral, Games marigold, Events teal, Jobs leaf green, To-let sky blue, Points gold.

**2. 3D background** (`src/components/Backdrop.tsx`)
- Replace the QR squares and tickets with shaded shapes from rickshaw painting: marigold flower, wheel, kite, peacock feather. Drawn as SVG with CSS depth, not a 3D library, so cheap phones stay fast. Reuse the existing layers and tilt loop. Still and faint inside the app.

**3. Welcome and sign-in, one page on every device**
- `src/pages/PhoneAuth.tsx` becomes `WelcomeAuth.tsx`, used at all sizes. Laptop: waves on the left, form on the right, with the same curved edge turned upright (a `side` option in `RibbonScene.tsx`).
- **Icon rings on the lines:** six small badges (Help, Games, Events, Jobs, To-let, AI), each in a marigold petal ring, ride along the waves. The positions come from the same loop that draws the waves, so they travel with them when the page turns to Sign up. They never cover the title or the form.
- New wave colours: teal, coral, marigold.
- Remove `WideAuth`, `WideWelcome` and whatever only they used (`FeatureRing`, `IconOrbit` if nothing else needs them). This also removes the demo cards that show real names. The Contact link comes back in the footer line.

**4. Home** (`src/pages/Dashboard.tsx`)
- A short wave header in the welcome style with the greeting. The parts of the app sit on the wave as tappable badges. They only bob a little, so they are easy to hit. This replaces `HomeRing` / `MiniDeck`.

**5. Search box**
- New `SearchBox.tsx`: people (`searchPeople` in `src/lib/people.ts`), pages and actions, and my events. Laptop: a box at the top right on every page. Phone: the search icon opens the same box full width.
- "People" leaves the left bar. `/people` stays for requests, linked from the results and showing how many are waiting.

**6. Quick actions menu**
- A "Create" drop-down at the top of the left bar and of the phone side bar: ask for help, new event, new post, add game, post a job, post a to-let, scan. One shared `ACTIONS` list in `navItems.ts`, which also replaces `QUICK` on Home. Works with the keyboard.

**7. Pull down to reload the feed**
- New `usePullRefresh.ts` used by `Feed.tsx`, with the two hands of the logo meeting as you pull. Reloads posts and stories. The browser's own pull-to-reload is switched off there so the two don't clash.
- A computer has no pull gesture, so it gets a Refresh button beside "Feed"; pressing Home while on Home also reloads.

**8. Reactions**
- Own coloured faces (SVG) instead of grey line icons, each with its own colour and motion, plus **Angry**. `REACTIONS` in `src/lib/feed.ts`, `PostCard.tsx`, `.like-*` in `index.css`.
- Migration: allow `'angry'` in the `feed_reactions` check and in `react_feed`.

**9. English and Bangla switch**
- A small "EN | বাং" switch on the welcome page, in the laptop top bar, in the phone side bar and in Settings. It changes the page at once, without a reload, and is remembered. First visit: Bangla if the phone is set to Bangla, else English.
- Own small helper, `src/lib/i18n.ts`: `t('English words')` looks up a Bangla list that is only downloaded when needed. Anything missing shows in English, never blank. Dates and numbers use Bangla digits.
- About 1,000 texts plus about 220 database messages (translated where they are shown, in `errorText`) and notification texts. Release 1 does its own screens and all bars; every later release does its pages while they are redesigned, so each page is opened once. A test lists texts that have no Bangla.
- A Bangla font with an open licence, served from our own site and loaded only for Bangla. This is the only package added besides the glass kit's own files.
- What people write themselves is not changed; the existing Translate button stays for that. The AI helper already answers in both languages.
- The Bangla is written by me, so a native reader should check it, above all Terms and Privacy. Until then those two say the English version counts.

**10. Glass, theme and side bar**
- **Liquid-glass kit** (`liquid-glass` skill): today it is only on Jobs and Tickets. Install the missing parts as they are, at the pinned version, after reading the files and the licence, and never edit them: `GlassSearch` for the search box, `GlassDropdownMenu` for Create, `GlassSelect` for the feed choice, `GlassTabs` for section tabs and the event type, `GlassDialog` for delete questions, `GlassToaster` for "Deleted, Undo", `Switch` and `Checkbox`.
- Glass goes on controls only. Panels and text cards stay plain and readable. Few glass pieces per screen, because each costs drawing time on a cheap phone; if a phone gets slow, that spot keeps the CSS glass.
- **Theme ink wipe:** the new theme spreads out as a circle from the button that was pressed (`src/lib/theme.ts` already uses the browser's page transition; it only needs the starting point). Older browsers just switch.
- **Phone side bar** narrower: about 70% of the screen, at most 272 px, checked with Bangla words too.

## Release 2: every other page looks good (rest of point 10)

- First the shared parts, so all pages change together: `src/components/ui.tsx` (`Card`, `PageHeader`, `EmptyState`, `Button`), `SectionTabs`, glass styles, top, bottom and left bars.
- Then section by section, each its own small release: Help · Games · Jobs and To-let · Points, Profile, History · Tickets and Stay · Settings, Notifications, Admin, About and legal pages.
- For each page: one clear main action, its section colour, a short wave header, a useful empty state, one entrance animation. Nothing loops behind text people read. "Reduce motion" is respected inside the app.
- Run `/unslop` on each finished screen.

**Made for every age, on first sight** (applies to releases 1 to 4)
- Body text at least 16 px, small text at least 13 px, strong contrast, buttons at least 44 px tall.
- Every icon has a word beside or under it. Short everyday words, no jargon.
- The same place for the same thing on every page: title, main button, then the list. Nothing important hidden behind a gesture only.
- Bright and playful enough for young people, calm enough for older people: colour in the header and icons, plain quiet surfaces behind reading text.
- Pages of Events and chat get the new look here too, so nothing looks old while their features are being built.



**Where each animation is used** (shared small pieces, built once in the first release that needs them; no animation library)

| Animation | Used for | Not used for |
|---|---|---|
| Number odometer (`GlassCounter`, already in the project) | points, streak, guest count, food amounts, budget per person | every number on a page |
| Text decode | an invite code and the recovery code when first shown | titles and normal text: hard to read, above all for older people and in Bangla |
| Drag, lift and reorder | my list of coming events, each event's day plan, checklist, food list, tasks, map stops, and the quick actions on Home | feed, messages, notifications: time order matters there |
| Avatar fan-out | people in an event (cards, chat header), who is coming | places with one person |
| Swipe | notifications (delete), messages list (archive, mute), event list items (delete) | feed posts: clashes with sideways scrolling |
| Checkmark draw | checklist tick, "I'm going", handshake accepted, form sent | ordinary button presses |
| Delete collapse | anything removed from a list; the rest slides up | |

- Every swipe and drag also has a visible button (a menu, or Move up / Move down), so it works with a keyboard, a mouse and for people who don't know the gesture.
- Deleting something small happens at once with Undo. Deleting an event or a chat still asks first.
- My events start in date order; if I drag them, my order is saved for me only (`tour_members.position`). Inside an event the order is saved for the whole group: `tour_items.position` with a `reorder_event_items` function that only members can call. The Home order is kept on the device.

## Release 3: Events (point 6)

**Database** (one new migration, only adds):
- `tours.event_type`: `tour` (all existing rows), `party`, `study`, `other`, and `direct` for release 4. Place and dates become optional except for tours; study projects may run up to a year.
- `tour_members`: `rsvp` (going / maybe / no), `extra_guests`, `food_choice`. `tour_items.kind` gains `food`, `task`, `link`, plus a quantity.
- `create_event` (checks per type); `create_tour` stays for older app versions. Shabash points stay for **tours only**, so nobody can farm points with fake parties.

**What each type gets** (one table in new `src/lib/events.ts`; `ChatTray`, the settings panel and the new-event form all read it):

| Type | Its own tools | Shared by all |
|---|---|---|
| Tour | everything as today: tickets, hotels, map, day plan | chat, calls, files, |
| Party | venue on the map, who is coming and extra guests, food list with amounts for the head count, who brings what, budget per person | polls, pins, checklist, |
| Study project | tasks with a person and due date, links, file shelf, several files at once, drag and drop, screen sharing in calls (laptop) | costs, games, invite link |
| Other | place, guest count, checklist | |

**Screens:** `/events`, `/events/new` (pick the type first, then a short form), `/events/:id`. All `/tours/...` addresses redirect and keep everything after `?` and `#`, because old invite links carry the chat secret there. Update `tabFor`, `inChat`, `afterLogin.ts`, `assistant.ts`, `active.ts` and the AI helper's knowledge text.

**Bug to fix here:** `decrypt()` in `e2ee.ts` drops `poll` and `vote`, so polls can't show. Return them (checked for size and type) and add a test.

## Release 4: private chat and full history (points 7 and 9)

**Private chat**
- `open_direct(other)`: only for two people who shook hands and haven't blocked each other; one chat per pair. Both are plain members, so nobody can delete the other's messages. No invite code works on it.
- Sending is refused by the database if the handshake is removed or someone is blocked. The old messages stay readable.
- `/messages`: private chats and event chats with unread counts. A chat icon with a badge in the top bar, a row in the left bar, and a Message button on profiles and in people search.
- Already there: text, photos, files, voice notes, replies, pins, polls, calls. **New for all chats:** message reactions, edit, unsend, delete for me, forward, seen, typing, mute, search in the chat.
- Reactions, edits and game moves are locked hidden messages, the way votes already work, so the server can't read them.
- Two games inside the chat: three in a row and four in a row (rules in a tested file).
- An incoming call screen with Answer and Decline while the app is open; a push notification otherwise. Uses `TourCall` as it is.
- Haatmilao AI is not available in private chats, so everything there stays encrypted. Notifications only say "New message".
- Photos default to the smaller size in private chats, to stay inside the free storage.

**Full history with a recovery code**
- The app makes a random 24-character code and shows it once (copy or download). It locks a backup key on the phone; the server stores only the locked version.
- The backup key is registered like one more device. The existing key sharing (`tour_key_missing`, `share_tour_key`) then covers every chat by itself.
- New phone: type the code and all chats open. Settings can make a new code. Clear warning: without the code and without any old phone, nobody can open old messages, us included.
- Migration: `key_backups`; the backup doesn't count toward the 8-device limit; `tour_keys` also keeps the sender's public key, so a backup still opens after the sender changes phones.

---

## How each release goes out

1. Write the short plan in `planning/plans/`, and record the decisions in `planning/PROJECT_DETAILS.md`.
2. Tests first for database rules, chat keys, event types and game rules.
3. Database change first, then the app. If I'm blocked from running the database or function step, the owner gets the exact `!` command, and I say plainly that it isn't live yet.
4. Commit, pull, push, deploy (standing permission), check the live site, update `planning/` and graphify.
5. Start the next release at once. I stop only if something would cost money, delete user data, or is blocked by permissions; then I carry on with the parts that are not blocked and report it at the end.

## Verification

- `npm run build`, `npm test`, `npm audit --omit=dev`, and SQL tests in `tests/sql/` (rolled back, keep nothing).
- Browser run on the built app at 375, 414, 768 and 1280 px, light and dark: no sideways scroll, no console errors, axe clean, pictures looked at. Update the sign-in step in the check scripts for the new laptop page.
- **Every release:** each page in English and in Bangla (long Bangla words must not break the layout), with "reduce motion" on, and drag and swipe also by their buttons.
- **Release 1:** language switch and theme wipe on the welcome page and inside the app, opening, sign in, turn to Sign up, search, menu by keyboard, pull to reload with touch, each reaction including Angry.
- **Release 3:** create one event of each type; the right tools show; an old `/tours/join/...#k=` link still opens with its history; a party can't earn points.
- **Release 4:** two existing test accounts in two browsers: message, file, voice note, edit, unsend, game, call. Rows in the database are unreadable. A third account can't read or join. After removing the handshake, sending fails. A fresh browser with the code reads all history; with a wrong code it reads nothing.
- Not possible here: real phones and real mobile networks. The owner checks the pull gesture, calls and push on a phone after each release.

## Limits to know

- Encryption hides what is said, not who talked to whom and when; the server needs that to deliver messages.
- The chat list shows "Photo" or "Message" with the time, not the words.
- Calls connect directly for up to 6 people. On some mobile networks they need the free relay keys that `turn-credentials` already supports.
- Free storage is shared by the whole app, so files stay at 9.5 MB each.
