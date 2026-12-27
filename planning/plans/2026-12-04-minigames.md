# Minigames, game streak, SDG wheel, no blob, smaller map: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Games section with 6 original daily games, points, badges, a weekly circle leaderboard and a game streak that pays +1 credit per 7 days (capped); plus a spinning SDG wheel, no liquid blob, and a smaller rounded Nearby map.

**Architecture:** Each game's puzzle generator, answer checker and scorer is pure TypeScript in `supabase/functions/_shared/games/`, imported by both the React screens and the `games` Edge Function. The browser sends only the answer; the Edge Function rebuilds today's puzzle, scores it and calls a service-role-only Postgres function that stores the play and pays points, badges, milestones and the capped credit.

**Tech Stack:** React 19 + Vite + TypeScript, Tailwind 4, SVG/CSS animation, Supabase (Postgres, Edge Functions on Deno), Node's built-in test runner. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-04-minigames-design.md`

## Global Constraints

- 100% free: no new package, no paid service, no external asset.
- Daily puzzle = same for everyone on a Dhaka date (UTC+6); `seed = hash(game + ':' + day)`.
- First finished play of a game per day is the scored one; later plays are practice (no points, not stored).
- Points: visit +2 once a day; play 0–10 from score, +5 on a win; max 15 per game per day.
- Streak milestones: 3 → +10, 7 → +25, 14 → +50, 30 → +100 points, each with a badge, once per streak run.
- +1 credit (ledger kind `game_streak`) when the game streak hits a multiple of 7, never within 6 days of the last one.
- Leaderboard: per circle, points since Monday (Dhaka), top 10 + me, first names only, members only.
- Game ids: `relay-rush`, `twin-trails`, `spare-dash`, `safe-or-not`, `how-far`, `handshake-beat`.
- UI per `planning/DESIGN_GUIDE.md`: glass cards, lucide icons 18 px, mono numbers, no emoji, sentence case, 375 px first, 414 px checked, no sideways scroll.
- Imports between `_shared/games` files use explicit `.ts` extensions (Deno needs them).

## Review Focus

- A second scored submission for the same game and day: must return the stored result, never pay twice.
- A submission just after midnight Dhaka for yesterday's puzzle: the server scores against the day it receives it; the client fetches the day from the server response and shows "new puzzle" if it changed.
- A malformed or oversized answer (wrong types, 10 000 taps): the Edge Function rejects it with 400, nothing stored.
- A user in no circle or several circles: leaderboard takes a circle id the user belongs to; non-members get an error.
- Deleting an account: all game rows cascade away (foreign keys to profiles with `on delete cascade`).

---

### Task 1: Remove the liquid blob

**Files:** Delete `src/components/ThemeLens.tsx`, `src/lib/lens.ts`. Modify `src/pages/Landing.tsx`, `src/components/FeatureRing.tsx`, `src/components/welcome.css`, `src/index.css` (data-scope block if only used by the lens). Move orbit tests from `tests/lens.test.ts` to `tests/orbit.test.ts`; delete `tests/lens.test.ts`.

- [ ] Remove `<ThemeLens>` and the `copy` variant of `WelcomeBody` in Landing; drop `.lens-copy` filter in `logoToRing`.
- [ ] Remove `isMirror` from FeatureRing and the mirror-only code paths.
- [ ] Remove `.lens-*` CSS and `data-scope` rules that nothing else uses (`grep -rn "data-scope" src` must show no users before removing).
- [ ] `npm test` and `npm run build` pass; welcome page at 375 px shows ring, logo, sign-in morph still works.
- [ ] Commit `refactor: remove the liquid lens from the welcome page`.

### Task 2: Smaller rounded Nearby map

**Files:** Modify `src/pages/Home.tsx` (map `className`, wrapper margins).

- [ ] Phones: `h-[26dvh] min-h-44`, 16 px side margins, `rounded-2xl overflow-hidden`; tablets same rounded card; laptop split keeps `lg:h-full`, rounded.
- [ ] Recentre button still inside the map. Build passes; check 375/414 px.
- [ ] Commit `style: smaller rounded map on Nearby`.

### Task 3: Spinning SDG wheel on About

**Files:** Create `src/components/SdgWheel.tsx`, `src/lib/sdg.ts` (17 goals: number, short name, official colour; served set {4,5,8,10,11,13}; `wheelSegments(n, r0, r1)` → SVG path strings). Test `tests/sdg.test.ts`. Modify `src/pages/About.tsx`, `src/index.css` (`@keyframes sdg-spin`).

- [ ] Test: `SDG_GOALS.length === 17`; colours are 7-char hex; `wheelSegments(17, 40, 100)` returns 17 paths each starting with `M`.
- [ ] Implement; wheel spins 60 s per turn, pauses on hover/focus, served goals full colour, others 35% opacity, logo in middle, `role="img"` with an aria-label listing the served goals.
- [ ] Place above the existing goal list. Build; check 375 px (wheel ≤ 280 px wide).
- [ ] Commit `feat: spinning SDG wheel on About`.

### Task 4: Shared game core

**Files:** Create `supabase/functions/_shared/games/core.ts`. Test `tests/games-core.test.ts`.

**Produces:**
- `type GameId = 'relay-rush' | 'twin-trails' | 'spare-dash' | 'safe-or-not' | 'how-far' | 'handshake-beat'`
- `GAME_IDS: GameId[]`
- `hashSeed(text: string): number` (FNV-1a 32-bit)
- `rng(seed: number): () => number` (mulberry32, [0,1))
- `pick<T>(r, list: T[]): T`, `shuffle<T>(r, list: T[]): T[]` (copy)
- `dhakaDay(d?: Date): string` ("YYYY-MM-DD", UTC+6)
- `dailySeed(game: GameId, day: string): number`
- `type GameResult = { score: number; max: number; won: boolean; detail: string }`
- `playPoints(r: GameResult): number` = `round(10 * score / max)` clamped 0..10, plus 5 if won.

- [ ] Tests: same seed → same sequence; different days → different seeds; `dhakaDay(new Date('2026-12-04T18:30:00Z')) === '2026-12-05'`; `playPoints({score:5,max:10,won:true}) === 10`; max 15.
- [ ] Implement, tests pass, commit `feat: shared game core`.

### Task 5: Database for games

**Files:** Create `supabase/migrations/20261208090000_games.sql`, `tests/sql/games.test.sql`.

**Produces (SQL):**
- tables `game_plays`, `game_points`, `game_badges` as in the spec, RLS select own rows, cascade on profile delete.
- `credit_ledger_kind_check` adds `game_streak`.
- `record_game_play(p_user uuid, p_game text, p_day date, p_score int, p_max int, p_won bool, p_points int, p_answer jsonb) returns jsonb` (security definer, execute revoked from public/anon/authenticated): if a play exists for (user, game, day) return `{"repeat":true, ...stored}`; else insert play + `play` points; if won: compute streak over distinct won days ending p_day; pay milestones at 3/7/14/30 if not paid since the run started (milestone row note `streak_N` with day ≥ run start); badges `first_win`, `streak_3/7/14/30`, `master_<game>` (5 won days), `full_house` (6 wins on p_day); credit `game_streak` +1 when streak % 7 = 0 and no `game_streak` ledger row in (p_day − 6, p_day]; update `profiles.credits`. Returns `{repeat, points, streak, new_badges[], credit}`.
- `daily_checkin() returns int` (authenticated): +2 `visit` once per Dhaka day; returns points added (0 or 2).
- `my_game_summary() returns jsonb`: `{today, streak, won_days[] (last 60), points_today, points_week, plays_today: [{game, score, max, won, points}], badges: [{badge, earned_at}]}`.
- `game_leaderboard(p_circle uuid) returns table(user_id uuid, first_name text, points int, place int)`: raises if caller not a member; top 10 plus caller.

- [ ] Write `tests/sql/games.test.sql` (begin … rollback; DO blocks that `raise exception` on failure): repeat play pays once; 7 won days → exactly 1 credit; day 14 pays the 2nd credit; a credit 3 days ago blocks a new one; milestone 3 paid once per run; non-member leaderboard raises; `authenticated` cannot execute `record_game_play`.
- [ ] Apply: `npx supabase db push --remote --yes`; run `npx supabase db query --remote --yes -f tests/sql/games.test.sql` → no ERROR.
- [ ] Commit `feat: game plays, points, badges, streak credit (database)`.

### Task 6: `games` Edge Function + registry

**Files:** Create `supabase/functions/_shared/games/index.ts` (registry), `supabase/functions/games/index.ts`.

**Produces:**
- `type GameDef<P, A> = { id: GameId; make(seed: number): P; check(p: P, answer: unknown): A | null; score(p: P, a: A): GameResult }`
- `GAMES: Record<GameId, GameDef<any, any>>`
- POST `{ game, answer }` → `{ day, result: GameResult, points, repeat, streak, new_badges, credit }`; 400 on unknown game / `check` null / body > 20 kB; 401 without sign-in; 429 over 60 calls/hour (count rows in `game_plays` + an in-function log via `ai_requests`-style table is not needed: count this user's `game_points` rows in the last hour + rejected calls are cheap, so use a per-isolate Map as a soft limit).
- Deploy: `npx supabase functions deploy games --no-verify-jwt --use-api --yes`.
- [ ] Commit `feat: games Edge Function`.

### Task 7: Client games API + Games hub

**Files:** Create `src/lib/games.ts` (client API), `src/hooks/useGames.ts`, `src/pages/Games.tsx`, `src/pages/GamePlay.tsx` (loads the game screen by id, shows the result sheet), `src/games/meta.ts` (title, one-line rule, lucide icon per game). Modify `src/App.tsx` (routes `games`, `games/:id`), `src/components/AppShell.tsx` (sidebar Explore: Games), `src/pages/Me.tsx` (row), `src/pages/Dashboard.tsx` (Games card), `src/components/StreakCard.tsx` (chip shows the longer of helping/game streak).

**Produces:** `submitGame(game: GameId, answer: unknown): Promise<SubmitResult>`; `checkIn(): Promise<number>`; `loadSummary(): Promise<GameSummary>`; `loadLeaderboard(circle: string): Promise<Row[]>`; `useGames()` → `{ summary, reload }`; each game screen component signature `({ puzzle, practice, onDone(answer) }) => JSX`.

- [ ] `checkIn()` once per app open (AppShell effect, remembered per day in localStorage).
- [ ] Hub: streak card (days, week dots, next milestone, days to next credit), points today/week, 6 tiles, leaderboard (circle picker if several), badges grid.
- [ ] Build; check 375/414; commit `feat: Games hub`.

### Tasks 8–13: The six games (one task each, same shape)

Each: logic file `supabase/functions/_shared/games/<id>.ts` exporting a `GameDef`, test `tests/game-<id>.test.ts`, screen `src/games/<Name>.tsx` (+ CSS if needed), registered in `_shared/games/index.ts` and `src/games/meta.ts`; redeploy `games`; commit `feat: <name> game`.

Common tests per game: `make(seed)` is deterministic; `check` rejects malformed answers (null, wrong types, too long); the best answer scores `max` and wins; a poor answer scores less.

8. **Relay Rush** (`relay-rush`): puzzle `{ places: {id,name,x,y}[] (8), links: [a,b][], riders: {id,name,color,path: placeId[], depart: min, speed}[] (6), from, to, start: min }`; answer `riderId[]` (≤ 4); valid if consecutive riders share a place on their paths after the previous drop, timing respected (rider reaches the hand-over place at or after the item); score: best hops/arrival = 10 via exhaustive search, else `max(3, 10 − 2·extraHops − ⌊lateMin/10⌋)`; win = valid. Generator guarantees at least one valid chain of 2–3 hops.
9. **Twin Trails** (`twin-trails`): 12 cards (6 trips × 2; 2 decoys share places with a different time); answer = flip order `number[]` (≤ 120, pairs of indices); replay counts flips until all matched; score = `max(1, 10 − max(0, (flips/2 − 6)))`; win = all pairs.
10. **Spare Minutes Dash** (`spare-dash`): 6–7 tasks `{id, title, x, y, minutes, value}` around the stop, walking 1 grid unit = 1 min, 15 minutes; answer `taskId[]`; valid if total walk + task time + walk back ≤ 15; best by trying all orders of subsets; score = `round(10 · value / best)`; win ≥ 70%.
11. **Safe or Not?** (`safe-or-not`): bank of 40 `{text, safe, tip}` in `safe-or-not-bank.ts`; puzzle = 5 picks; answer `boolean[5]`; score 2 per correct; win ≥ 4 correct.
12. **How Far?** (`how-far`): `dhaka-places.ts` with ~30 real places (name, lat, lng); 5 pairs 2–20 km apart; answer `number[5]` km (0–40); round points = `max(0, 2 − 4·|err|/actual)` (2 = exact, 0 at ≥ 50% off); score sum (max 10); win = mean |err|/actual ≤ 0.25. Screen uses the existing Leaflet map with two pins and a slider.
13. **Handshake Beat** (`handshake-beat`): 20 beat times (ms) from the seed, gaps 900→450 ms; answer = tap times `number[]` (≤ 40); each beat matched to nearest unused tap: ≤ 60 ms perfect (1), ≤ 140 ms good (0.6), else miss; reject if > 40 taps or every offset exactly 0; score = round(sum·10/20); win ≥ 14 hits (perfect or good).

### Task 14: Wrap-up

- [ ] `npm test`, `npm run lint`, `npm run build` pass; screenshots at 375/414 with `node scripts/screenshots.mjs`; no sideways scroll.
- [ ] Update `planning/STATUS.md`, tick `planning/ROADMAP.md`, refresh `planning/TOMORROWS_PROMPT.txt`, add decision to `planning/PROJECT_DETAILS.md`; Haatmilao AI knows `/games` (allowed routes in `_shared/assistant-guard.ts` + prompt).
- [ ] Deploy `npx vercel deploy --prod --yes`, pull, commit, push.
