# Admin panels and privacy: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Report and block for everyone, a circle admin screen, a main admin screen for the two team members, and no private details leaking to anyone (admins included).

**Architecture:** Three new SQL migrations (privacy fix, moderation, main admin) with row level security and `security definer` functions; one Edge Function (`admin-ban`) for the Supabase Auth ban that needs the server key; new React screens in the same app, reached from the sidebar and Settings.

**Tech Stack:** Supabase Postgres + Edge Functions (Deno), React 19 + React Router 8 + Tailwind 4, node:test, Playwright-core e2e scripts.

**Spec:** `docs/superpowers/specs/2026-12-04-admin-panels-design.md`

## Global Constraints

- 100% free: Supabase free tier, no new paid service, no new npm dependency.
- The server key stays in Edge Functions; nothing secret in client code or commits.
- Admin rights are checked in the database (every admin function raises `Admins only` for others).
- No screen or function returns another person's email, credits balance or ledger, exact location, trips, chats, gender, CVs or AI requests.
- Demo main admins: `arnob.admin@haatmilao.test`, `niloy.admin@haatmilao.test` (demo password from `.env.local` `DEMO_PASSWORD`).
- Mobile-first 375–414 px, no sideways scroll, clear glass (never misty), follow `planning/DESIGN_GUIDE.md`.
- Every SQL test runs in one rolled-back transaction: `npx supabase db query --remote --yes -f tests/sql/<file>.sql` (no output = passed).
- Apply migrations: `npx supabase db push --remote --yes`. Deploy a function: `npx supabase functions deploy <name>`. Deploy the site: `npx vercel deploy --prod --yes`.
- After each task: `npm run build`, `npm test`, commit as Arnob-HRes ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, pull, push.

## Review Focus

1. Removing or demoting a circle's last admin: refused with `A circle needs at least one admin` (test in Task 2).
2. Reporting something the reporter cannot see (a chat they are not in): refused with `You can only report what you can see` (Task 2).
3. A normal member calling any `admin_*` function or `handle_report` on another circle: `Admins only` (Task 3, Task 2).
4. A banned person whose sign-in is still valid tries to post or accept: refused with `Your account is suspended` (Task 3).
5. Two people who blocked each other: neither sees the other's posts, and accepting through Quick scan is refused with `You can't help this person` (Task 2).

---

### Task 1: Credits balance becomes private

**Files:**
- Create: `supabase/migrations/20261206090000_private_credits.sql`
- Create: `tests/sql/privacy.test.sql`
- Modify: `src/hooks/useSession.tsx:39` (explicit columns + `my_credits()`), `src/pages/PostDetail.tsx:40` (explicit public columns), `src/pages/Opportunity.tsx:62`, `src/pages/Settings.tsx:121` (check they don't select `credits` or `*`)

**Interfaces:**
- Produces: `public.my_credits() returns integer`; constant `PUBLIC_PROFILE = 'id, full_name, bio, skills, verified, helps_given, rating_sum, rating_count, created_at'` exported from `src/lib/supabase.ts`.

- [ ] **Step 1: Write `tests/sql/privacy.test.sql`.** As `authenticated` with Mitu's claims: `select credits from public.profiles where id = rafi` raises `permission denied` (catch with `exception when insufficient_privilege`); `select full_name from public.profiles where id = rafi` works; `public.my_credits()` equals Mitu's balance read as the owner before switching role. Also assert, as Mitu, zero rows readable from `trips`, `presence`, `private_details`, `ai_requests`, `credit_ledger` belonging to Rafi.
- [ ] **Step 2: Run it; expect a failure on the credits assertion.**
- [ ] **Step 3: Migration.** `revoke select on public.profiles from authenticated; grant select (id, full_name, bio, skills, verified, helps_given, rating_sum, rating_count, created_at) on public.profiles to authenticated;` plus `my_credits()` (`security definer`, `stable`, returns the caller's balance). Apply with `db push`.
- [ ] **Step 4: Client.** `useSession` loads `PUBLIC_PROFILE` columns for me plus `rpc('my_credits')` and sets `profile.credits`; every other `from('profiles')` uses `PUBLIC_PROFILE` or a narrower list. `Profile.credits` stays in `src/types.ts`.
- [ ] **Step 5: Run the SQL test (no output), `npm run build`, `npm test`.** Then check on the live site that Home, Wallet and a post page still show the right credits.
- [ ] **Step 6: Commit** `fix: other people's credit balance is private`.

### Task 2: Report, block, hide and circle admin (database)

**Files:**
- Create: `supabase/migrations/20261206100000_moderation.sql`
- Create: `tests/sql/moderation.test.sql`

**Interfaces:**
- Produces tables: `app_admins(email text primary key)` (seeded with the two demo emails); `reports(id, reporter_id, circle_id null, kind, target_id, target_user null, reason, note ≤280, snapshot ≤600, status 'open'|'hidden'|'dismissed'|'banned', handled_by, handled_at, created_at)` with a unique open report per (reporter, kind, target); `blocks(blocker_id, blocked_id, created_at)`; `circle_announcements(id, circle_id, body ≤280, created_by, created_at)`. New column `hidden_at timestamptz` on `posts`, `messages`, `place_questions`.
- Kinds: `post, message, listing, tour, place_question, user`. Reasons: `spam, scam, harassment, unsafe, banned_item, other`.
- Functions:
  - `is_app_admin() returns boolean`: `lower(auth.jwt()->>'email')` in `app_admins`.
  - `is_circle_admin(p_circle uuid) returns boolean`.
  - `is_blocked_between(p_other uuid) returns boolean`: either direction with `auth.uid()`.
  - `my_admin_status() returns json`: `{app_admin bool, circles uuid[] (where I am admin), banned bool}`. `banned` reads `public.bans` from Task 3; in this task it returns `false`, and Task 3 replaces the function.
  - `report_content(p_kind text, p_target uuid, p_reason text, p_note text default '') returns uuid`: checks the reporter can see the target (post: member, party or open shared; message: `is_participant`; listing: active or own; tour: `is_tour_member`; place_question: member; user: exists, not me). It fills `circle_id`, `target_user` and `snapshot` server-side.
  - `admin_reports(p_circle uuid default null, p_status text default 'open') returns table(kind, target_id, target_user, target_name, circle_id, circle_name, reasons text[], notes text[], snapshot, reports int, first_at, status)`: grouped by target, without reporter ids. A circle admin passes their circle; a main admin may pass null (all). Others get `Admins only`.
  - `handle_report(p_kind text, p_target uuid, p_action text) returns void`, with action `hide` or `dismiss`:
    - Allowed for a main admin or an admin of the target's circle.
    - `hide`: post → `hidden_at`, and `status='cancelled'` if open; message/place_question → `hidden_at`; listing → `active=false`. For `user`/`tour` it raises `Main admins handle people and tours` unless the caller is a main admin, and then only `dismiss` applies.
    - Marks all open reports on that target with the new status.
  - `block_user(p_user uuid)`, `unblock_user(p_user uuid)`. RLS: I see my own blocks.
  - `remove_member(p_circle uuid, p_user uuid)`, `set_member_role(p_circle uuid, p_user uuid, p_role text)`: for circle admins of `p_circle` or main admins. Refuse when it would leave the circle with no admin.
  - `post_announcement(p_circle uuid, p_body text) returns uuid`, `delete_announcement(p_id uuid)`. Members read announcements of their circles.
  - `circle_stats(p_circle uuid) returns json`: `{members, helps_week, credits_week, open_asks, top_categories text[3]}`, for circle admins or main admins.
- Policy changes:
  - posts: add `and (hidden_at is null or author_id = auth.uid()) and not public.is_blocked_between(author_id)`.
  - messages: `hidden_at is null or sender_id = auth.uid()`.
  - place_questions: `hidden_at is null or asked_by = auth.uid()`.
  - reports: the reporter only.
- Trigger `posts_guard` (`before update of helper_id`): raise `You can't help this person` when helper and author are a blocked pair.

- [ ] **Step 1: Write `tests/sql/moderation.test.sql`.** Use demo users, rolled back. Assert:
  - Mitu reports Rafi's post with `scam` → a row with `snapshot` = the post title + body. A second report → `You already reported this`.
  - Mitu reports a message in a chat she is not in → `You can only report what you can see`.
  - Arif, an ordinary member, calls `admin_reports(circle)` → `Admins only`.
  - Nusrat is made admin as the owner, then calls `handle_report('post', id, 'hide')`. Rafi still sees the post; Mitu no longer does; its reports are `hidden`.
  - Nusrat tries to demote herself while she is the only admin → `A circle needs at least one admin`.
  - Mitu blocks Arif → Mitu sees none of Arif's posts and Arif sees none of Mitu's. Arif accepting Mitu's shared post → `You can't help this person`.
  - `circle_stats` as Nusrat returns a `members` number; as Arif it returns `Admins only`.
  - An announcement is read by a member, and a non-member gets 0 rows.
  - With claims `email = 'arnob.admin@haatmilao.test'`, `is_app_admin()` is true; with Mitu's email it is false.
- [ ] **Step 2: Run it; expect a failure (functions missing).**
- [ ] **Step 3: Write the migration (signatures above); `db push`.** Grants: execute to `authenticated` for the user-facing functions; revoke from `public, anon`.
- [ ] **Step 4: Run `moderation.test.sql`, `quick_scan.test.sql`, `tours.test.sql`, `streak_bonus.test.sql` and `privacy.test.sql`.** All should print nothing.
- [ ] **Step 5: Commit** `feat: report, block, hide and circle admin (database)`.

### Task 3: Main admin and bans (database + Edge Function + demo accounts)

**Files:**
- Create: `supabase/migrations/20261206110000_main_admin.sql`, `supabase/functions/admin-ban/index.ts`, `tests/sql/admin.test.sql`, `scripts/e2e-admin.mjs`
- Modify: `scripts/seed-demo.mjs` (create the two admin accounts, join AIUB26, and as Arnob-admin make Nusrat an admin of AIUB26 with `set_member_role`)

**Interfaces:**
- Produces:
  - Tables:
    - `bans(user_id pk, reason ≤200, banned_by, banned_at)`. RLS: the banned person sees their own row; main admins see all.
    - `app_notices(id, body ≤280, created_by, created_at, active bool)`. RLS: signed-in users read active notices.
  - Functions (each raises `Admins only` unless `is_app_admin()`):
    - `admin_overview() returns json`: `{people, circles, open_posts, helps_done, credits_moved, open_reports, ai_today, banned}`.
    - `admin_users(p_search text default '', p_limit int default 50) returns table(id, full_name, verified, joined_at, circles int, posts int, helps_given int, rating numeric, open_reports int, banned boolean, is_admin boolean)`. It searches `full_name ilike`, never email.
    - `admin_user(p_user uuid) returns json`: `{profile (public columns), circles [{id,name,role}], posts [{id,title,status,created_at,hidden}], reports (as admin_reports rows about them), ban {reason, banned_at} | null}`.
    - `admin_circles() returns table(id, name, kind, members int, admins text[], posts int, open_reports int, created_at)`.
    - `admin_delete_circle(p_circle uuid)`: refused with `This circle has help in progress` while a post is `matched`.
    - `set_app_notice(p_body text) returns uuid`: makes earlier notices inactive; an empty body clears the notice.
  - Ban helpers:
    - `set_ban(p_user uuid, p_by uuid, p_reason text, p_banned boolean)`, service_role only. Ban: insert into `bans`, close and hide that person's open posts, mark open reports about them `banned`. Unban: delete the row.
    - `is_app_admin_user(p_user uuid) returns boolean`, service_role only; it reads `auth.users.email`.
    - `is_banned(p_user uuid) returns boolean`.
  - Changes to existing objects:
    - Replace `my_admin_status()` so `banned` reads `bans`.
    - Trigger on posts (`before insert`, and `before update of helper_id`): raise `Your account is suspended` when the author or new helper is banned.
    - Edge Function `admin-ban`: POST `{user_id, banned: boolean, reason?}` → `{ok:true}`. Order of checks:
      1. Caller signed in.
      2. `rpc('is_app_admin')` with the caller's token is true.
      3. Target is not the caller and not a main admin.
      4. `auth.admin.updateUserById(user_id, { ban_duration: banned ? '876000h' : 'none' })`.
      5. `rpc('set_ban')` with the server key.

- [ ] **Step 1: Write `tests/sql/admin.test.sql`.** Assert:
  - As Mitu, `admin_overview()` → `Admins only`.
  - As Arnob-admin (claims with that email), `admin_overview()->>'people'` is ≥ 8.
  - `admin_users('Rafi')` returns one row, and its columns contain no `email` or `credits` (check `pg_get_function_result`).
  - `set_ban` as the owner for Rafi → his open posts are `cancelled`, and as Rafi `create_post` raises `Your account is suspended`.
  - `set_app_notice('Maintenance at 10 pm')` → Mitu reads one active notice.
  - `admin_delete_circle` on a circle with a matched post → `This circle has help in progress`.
- [ ] **Step 2: Run it; expect failure.** Then write the migration, `db push`, and run all SQL tests (no output).
- [ ] **Step 3: Write `admin-ban` (same structure and CORS as `delete-account`) and deploy it.** Re-run `node scripts/seed-demo.mjs`.
- [ ] **Step 4: Write `scripts/e2e-admin.mjs`.** It signs in as Arnob-admin and calls `admin-ban` on a throwaway account created in the script:
  - expect `{ok:true}`;
  - that account's next `signInWithPassword` fails;
  - unban, then sign-in works;
  - banning Niloy-admin → 403;
  - banning yourself → 400;
  - as Mitu → 403;
  - finally delete the throwaway account through `delete-account`.
- [ ] **Step 5: Run `node scripts/e2e-admin.mjs`; expect all checks ✔.** Commit `feat: main admin, bans and demo admin accounts`.

### Task 4: Report and block in the app

**Files:**
- Create: `src/lib/moderation.ts`, `tests/moderation.test.ts`, `src/components/ReportSheet.tsx`
- Modify: `src/hooks/useSession.tsx` (add `isAppAdmin`, `adminCircleIds`, `banned` from `my_admin_status()`), `src/pages/PostDetail.tsx` (report the post; report each message from the other person; report/block the other person), `src/pages/Opportunity.tsx` (listing), `src/pages/Tour.tsx` (tour), `src/pages/Spare.tsx` (question), `src/pages/Settings.tsx` (Blocked people list with Unblock)

**Interfaces:**
- Produces:
  - `REPORT_REASONS: { value: ReportReason; label: string }[]` in this order:
    - `spam` 'Spam or ads'
    - `scam` 'Scam or asking for money'
    - `harassment` 'Harassment or hate'
    - `unsafe` 'Unsafe meet-up'
    - `banned_item` 'Banned item (cash, weapons, drugs, someone else's documents)'
    - `other` 'Something else'
  - `type ReportKind = 'post'|'message'|'listing'|'tour'|'place_question'|'user'`.
  - `noteError(note: string): string | null`: null when ≤ 280 characters, otherwise 'Keep it under 280 characters'.
  - `kindLabel(kind: ReportKind): string`, for example 'post' → 'request', 'place_question' → 'question'.
  - `<ReportButton kind target targetUser? label? />`: opens a bottom sheet with the reasons, a note, Send, and (when `targetUser` is set) 'Also block this person'. On success it shows 'Thanks. The circle's admins will look at it.'

- [ ] **Step 1: Write `tests/moderation.test.ts`.** Assert: `REPORT_REASONS.map(r => r.value)` equals the six values in order; `noteError('a'.repeat(280))` is null; `noteError('a'.repeat(281))` is 'Keep it under 280 characters'; `kindLabel('place_question')` is 'question'.
- [ ] **Step 2: Run `npm test`; expect failure.** Then write `moderation.ts` and run again: passes.
- [ ] **Step 3: Build `ReportSheet` and wire the buttons.** Use the existing sheet look from `Auth.tsx`'s EmailSheet: clear glass, and the swipe bar must not swallow button taps.
- [ ] **Step 4: Check on the live site at 390 px as Mitu.** Report one of Rafi's posts → success message; report again → 'You already reported this'; block and unblock Arif from Settings.
- [ ] **Step 5: Commit** `feat: report and block in the app`.

### Task 5: Circle admin screen

**Files:**
- Create: `src/pages/CircleAdmin.tsx` (route `/circle-admin/:id`)
- Modify: `src/App.tsx` (route inside the signed-in shell), `src/pages/Settings.tsx` ('Manage circle' for each circle in `adminCircleIds`), `src/pages/Dashboard.tsx` (newest announcement of the current circle and the active app notice, above the stats)

**Interfaces:**
- Consumes: `admin_reports`, `handle_report`, `remove_member`, `set_member_role`, `post_announcement`, `delete_announcement`, `circle_stats` (Task 2); `adminCircleIds` (Task 4).
- Produces: none for later tasks.

- [ ] **Step 1: Build the page.** Tabs: Reports, Members, Announce, Numbers.
  - Reports: each grouped report shows the snapshot, reasons, a count ('Reported by 2'), and Hide / Dismiss buttons.
  - Members: names with role, 'Make admin' and 'Remove' (with a confirm).
  - Opening the page without being an admin there redirects to `/`.
- [ ] **Step 2: Check on the live site at 375 and 414 px as Nusrat.** Hide Mitu's reported post, then confirm as Mitu that it is gone and as Rafi that it shows 'Hidden by an admin'. Post an announcement and confirm Mitu sees it on Home. As Arif, `/circle-admin/<id>` sends you to Home.
- [ ] **Step 3: Commit** `feat: circle admin screen`.

### Task 6: Main admin screen, suspended screen, nav entries

**Files:**
- Create: `src/pages/Admin.tsx` (routes `/admin` and `/admin/user/:id`), `src/components/Suspended.tsx`, `src/lib/adminApi.ts` (typed wrappers: `banUser(id, banned, reason)` calls `supabase.functions.invoke('admin-ban')`)
- Modify: `src/App.tsx` (routes; if `banned`, render `<Suspended />` instead of the shell), `src/components/AppShell.tsx` (an 'Admin' item with a shield icon, only when `isAppAdmin`), `src/pages/Settings.tsx` ('Admin panel' row for main admins)

**Interfaces:**
- Consumes: the Task 3 functions, `my_admin_status`.

- [ ] **Step 1: Build the page.** Tabs: Overview (the `admin_overview` numbers and the notice editor), People (search box + `admin_users` list), Circles (`admin_circles`, Delete with typed confirm), Reports (`admin_reports(null)`, with Hide/Dismiss and, for person reports, Ban).
  - The person page shows `admin_user` with Ban/Unban and a reason.
  - No email, credits, location, chat or gender appears anywhere.
  - Non-admins are redirected to `/`.
- [ ] **Step 2: Build the suspended screen.** Logo, 'Your account is suspended', the reason, and Sign out.
- [ ] **Step 3: Check on the live site at 390 and 1440 px.**
  - As Arnob-admin: the sidebar shows Admin; search 'Rafi'; ban the throwaway account, which then sees the suspended screen; unban.
  - As Mitu: there is no Admin item, and `/admin` sends you Home.
- [ ] **Step 4: Commit** `feat: main admin screen`.

### Task 7: Finish

- [ ] **Step 1: Run checks.** `npm run build`, `npm test`, all `tests/sql/*.sql`, `node scripts/e2e-admin.mjs`, plus `node scripts/e2e-flow.mjs` (nothing broken).
- [ ] **Step 2: Polish.** Run the `/unslop` pass on the three new screens, then take screenshots at 375 and 414 px in light and dark mode.
- [ ] **Step 3: Update the docs.**
  - `planning/STATUS.md`: the admin accounts, and how to swap in the real admin emails: `insert into public.app_admins values ('…'); delete from public.app_admins where email like '%.admin@haatmilao.test';`
  - `planning/ROADMAP.md`, the `PROJECT_DETAILS.md` decisions, `TOMORROWS_PROMPT.txt`.
  - Run `graphify update .`.
- [ ] **Step 4: Ship.** Deploy to Vercel, check the live site, then commit, pull and push.
