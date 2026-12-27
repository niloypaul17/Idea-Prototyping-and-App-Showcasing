# Messenger-style tour chat, calls and leftovers: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (CLAUDE.md: agents only when the owner asks). Steps use `- [ ]`.

**Goal:** The tour page becomes a full-screen Messenger-like encrypted chat with tray, pins, replies, chat settings,
backgrounds, emoji and E2EE calls; plus keyboard fix, permissions in Settings, terms wording, full-width layouts.

**Architecture:** `Tour.tsx` renders `ChatScreen` (fixed full screen on phones, full height beside the sidebar on
laptops). Sections (plan, checklist, costs, map, files, people, pinned, look) open in one `ChatSettings` sheet.
Replies travel inside the encrypted body; pins, background and default emoji are tour columns set by RPCs.
Calls are WebRTC mesh; signalling goes over a Supabase Realtime broadcast channel, every payload encrypted with
the tour's AES key (`lock.encrypt`).

**Tech:** React 19, TS, Tailwind 4, Supabase (Postgres, Realtime), Web Crypto, WebRTC. No new paid service.

**Spec:** `docs/superpowers/specs/2026-12-07-messenger-tour-chat-design.md`

## Global Constraints
- 100% free; no keys in client code. No purple, no pills, no emoji as UI icons, no em dashes in copy.
- Glass stays clear. Phones 375-414 px no sideways scroll; tablets/PC use the full width.
- Copy: "I'm 13 or older and I accept the Terms and Conditions" (full words).

## Review Focus
1. Keyboard open on iPhone/Android: composer stays above the keyboard, header stays visible.
2. Chat key missing on a new device: composer disabled with the waiting note, tray still opens.
3. Call with a member who has no camera / denies the mic: the call still connects audio-only or shows why.
4. Reply to a message that was deleted or not loaded: quote shows the saved snippet, no crash.
5. Long-press on touch must not also open the text selection / context menu; right-click on PC opens the menu.

---

### Task 1: Database: pins and chat look
**Files:** Create `supabase/migrations/20261213090000_tour_chat_look.sql`, `tests/sql/tour_chat_look.test.sql`
- tours: `chat_bg text default 'plain'` check in ('plain','mint','dusk','sand','sky','rose','night','dots'),
  `chat_emoji text default '👍'` (1-16 chars).
- tour_messages: `pinned_at timestamptz`, `pinned_by uuid references auth.users on delete set null` + index.
- `pin_tour_message(p_id uuid, p_pin boolean)`: any member of that tour; not ai/system rows.
- `set_tour_chat_look(p_tour uuid, p_bg text, p_emoji text)`: any member; nulls keep current.
- [ ] Test: member pins, outsider refused, bad bg refused; run in a begin/rollback dry run, then `db push`.

### Task 2: Pure helpers (TDD) in `src/lib/tourChat.ts`
- `quoteOf(text: string, max = 90): string` (one line, trimmed, ellipsis).
- `CHAT_BACKGROUNDS: {id, label, css}` list matching the SQL check.
- `bubbleGroup(prev, cur, next)` → `'single'|'first'|'middle'|'last'` (same author within 5 min).
- [ ] Tests in `tests/tourChat.test.ts`; `npm test` passes.

### Task 3: Chat screen (Messenger layout)
**Files:** Create `src/components/tour/ChatScreen.tsx` (header, thread, composer), `ChatTray.tsx` (plus tray),
`MessageMenu.tsx` (hold menu: Reply, Copy, Pin/Unpin, Delete, Report), `EmojiPicker.tsx`; modify `TourChat.tsx`
(keep logic, new markup), `Tour.tsx` (no tabs/header card; sections in `ChatSettings.tsx` sheet), `AppShell.tsx`
(hide top/bottom bars on `/tours/<uuid>`), `src/index.css` (`.chat-screen`, backgrounds, tray animation,
`overscroll-behavior: contain`).
- Header: back, avatar + title + "n people" (tap → settings), audio call, video call.
- Composer: plus, camera (`capture=environment`), photo, mic, text, emoji, default emoji (send/like).
- Tray (animated grid): Invite code, Share, Plan, Checklist, Costs, Map, Games, Files, Pinned, People, Ticket.
- Pinned bar under the header (latest pin, tap → scroll to it).
- [ ] Build; screenshot at 375 and 1440.

### Task 4: Keyboard and full-screen layouts
- `index.html` viewport adds `interactive-widget=resizes-content`.
- `src/hooks/useViewportHeight.ts`: sets `--vvh` from `visualViewport.height`, `html.kb-open` when the
  keyboard is up; chat screen height `var(--vvh, 100dvh)`; bottom nav and footer hidden on `kb-open`.
- Wider pages on md+ (remove narrow max-widths on main pages; tablets use full width).

### Task 5: Calls (E2EE)
**Files:** Create `src/lib/call.ts` (`TourCall` class: `start(kind)`, `join()`, `leave()`, `toggleMic()`,
`toggleCam()`, `flip()`, events), `src/components/tour/CallScreen.tsx`.
- Signalling: channel `tour-call:<tourId>`, broadcast `sig` with `{c: await lock.encrypt({t: JSON})}`;
  messages hello/offer/answer/ice/bye with `to`; newcomer says hello, existing peers offer (no glare). Max 6.
- Starting a call posts an encrypted chat message `{t:'Started a voice/video call', call:'audio'|'video'}`
  with @everyone notification; the bubble has Join.
- ICE: free STUN (Google, Cloudflare); TURN from Edge Function `turn-credentials` only if secrets exist.

### Task 6: Permissions in Settings, terms wording, Google
- Export `PermissionsList` from `PermissionsSheet.tsx`; Settings > Permissions uses it.
- `form.tsx`: "I'm 13 or older and I accept the Terms and Conditions"; error text "Terms and Conditions".
- Google: owner steps; then enable via Management API with the owner's client id/secret.

### Task 7: Map look (Unseen Bangladesh inspiration)
- Calm custom tiles (CARTO light/dark no-labels + labels layer), numbered checkpoint pins, dashed route line,
  place cards row under the map.

### Task 8: Leftovers from earlier sessions
Home freeze re-test; to-let photos and delete listing; one-tap apply with profile CV; games light/dark;
feature-card colours; light mode less white. Check each on the live site, fix what is broken.

### Task 9: Verify, ship
`npm run build`, `npm test`, `node scripts/e2e-tour-chat.mjs`, screenshots 375/414/768/1440, /unslop pass,
deploy, commit, pull, push; update STATUS, ROADMAP, TOMORROWS_PROMPT.
