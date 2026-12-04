# Minigames, game streak and rewards, SDG wheel, no blob, smaller map (design)

Date: 4 Dec 2026. Owner approved "start making all now" (all 6 games, A + B rewards).

## Why

People should have a reason to open Haatmilao every day, even on days they cannot help anyone.
The streak must not depend only on helping. Daily players get rewards.

## What the owner decided

- A **Games** section with 6 complete, original games, all about Haatmilao's own ideas.
- **Points** from the first visit of the day and from games. **Badges**, a **weekly leaderboard**, **streak milestones**.
- The **streak counts days you win a game** (visiting alone never counts).
- **+1 credit for every 7 days in a row**, strict cap: at most one such credit per 7 days (about 4 a month).
- **Remove the liquid blob** (ThemeLens) from the welcome page completely.
- **Nearby map smaller, with rounded corners.**
- **About page: an SDG wheel that spins.**
- Everything free: no new paid service, no new package.

## Approaches considered

1. **Plain React + SVG/CSS games, logic in shared TypeScript, wins checked by an Edge Function (picked).**
   Same tools as the rest of the app, no install, smooth on phones. The same puzzle code runs in the
   browser and on the server, so the server can replay an answer and score it itself.
2. A game library (Phaser, PixiJS) for a canvas. More power than these games need, a big download on
   mobile data, and a second way of building screens to explain in Q&A. Dropped.
3. Scores sent straight to the database from the browser. Simple, but anyone could post any score and
   take over the leaderboard and the credit. Dropped.

## Rules

### Daily puzzle and fairness

- Each game has **one daily puzzle**, the same for everyone that day (Dhaka date). It comes from a seeded
  random generator (`seed = hash(game + date)`), so client and server build the identical puzzle.
- The **first finished play of a game each day** is the scored one. After that the game can be played
  again for practice (a fresh random puzzle, no points, nothing stored).
- The browser sends the **answer** (moves, picks, taps), never the score. The `games` Edge Function
  rebuilds the puzzle, replays the answer, and works out the score and whether it is a win.
- Handshake Beat is a timing game, so its taps cannot be fully proven; the server still checks the taps
  fit the beat pattern and rejects impossible ones (too many, too exact). Daily points are capped for
  every game, so no single game can take over the board.

### Points

- First visit of the day: **+2** (`daily_checkin()`, once per Dhaka day). Does not touch the streak.
- Scored play: **0 to 10 points** from the game's score, **+5 for a win**. At most 15 per game per day,
  so at most 2 + 6 × 15 = 92 points a day.
- Streak milestones add bonus points (below). Points never turn into credits.

### Streak and the credit

- A **game day** = a Dhaka day on which you won at least one scored game.
- The **game streak** = game days in a row, ending today (or yesterday if you have not won yet today).
- Milestones: **3 days +10 points, 7 days +25, 14 days +50, 30 days +100**, each with a badge, each paid
  once per streak run (a broken streak can earn them again).
- **+1 credit** when the streak reaches 7, 14, 21, ... days. Ledger kind `game_streak`, paid only if no
  `game_streak` credit was paid in the 6 days before (unique per user and day too). So at most one credit
  per 7 days.
- The helping streak and its bonuses stay exactly as they are.

### Badges

First win · 3-day streak · 7-day streak · 14-day streak · 30-day streak · one "master" badge per game
(win it on 5 different days) · Full house (win all 6 games on one day). Stored once each.

### Weekly leaderboard

- Per circle, points since Monday (Dhaka time), top 10 plus my own place.
- Shows first names only. Only members of the circle can read it.

## The 6 games

Each game: a pure logic file (puzzle generator, answer checker, scorer) with unit tests, and a screen.

1. **Relay Rush**: a small city map (about 8 places, joined by street lines) and 5–7 commuters, each a
   coloured route line from one place to another with a leaving time. Get the parcel from A to B: tap
   commuters in order to build a chain. A hand-over works only where one commuter's route meets the
   next one's, and only if the next one passes after the item arrives. Score: fewer hops and an earlier
   arrival score more; the best possible chain (found by the same search as the real Relay Chain
   planner) scores 10. Win = any chain that delivers.
2. **Twin Trails**: a memory game. 12 face-down cards (6 pairs). Each card is a commuter's trip
   ("Kuril → Banani · 8:10", mode icon). Flip two at a time and find the Route Twins (same trip, same
   time). Near-miss cards (same places, different time) make it harder. Score from the number of flips.
   Win = all pairs found.
3. **Spare Minutes Dash**: you have 15 minutes at a bus stop. A small map shows 6–7 nearby tasks, each
   with walking time and task time and a help value. Pick tasks in order; the walk back to the stop
   must fit too. Score = help done compared with the best possible plan (worked out by trying every
   order, small enough to do exactly). Win = at least 70% of the best.
4. **Safe or Not?**: 5 short meet-up and travel scenarios a day, picked from a bank of about 40 written
   for Dhaka life. Choose Safe or Not safe; each answer shows a one-line tip. Score = 2 per correct
   answer. Win = 4 or 5 correct.
5. **How Far?**: 5 rounds. Two real Dhaka places are pinned on the map (from a list of about 30 well-known
   places with real coordinates). Guess the straight-line distance with a slider. Points per round from
   how close the guess is. Win = average error at or under 25%. (Renamed from "Fair Fare": a distance
   can be proven exactly; fares change and were not checked.)
6. **Handshake Beat**: two hands swing toward each other in a beat pattern that speeds up. Tap when they
   meet. Perfect / good / miss by timing; combos. 20 beats. Score from hits and timing. Win = 14 or more
   hits.

## Screens

- **`/games` (Games hub):** game streak card (days in a row, this week's 7 days, next milestone, next
  credit), today's points and week's points, the 6 game tiles (played today: score and win/loss;
  otherwise "Play today's"), the weekly leaderboard for my circle, my badges.
- **`/games/:id`:** the game, then a result sheet (score, win, points earned, streak change, any new
  badge or credit), "Play again for practice", back to Games.
- **Getting there:** sidebar Explore group (Games), Profile list, a card on Home, a card in the feature ring
  on Home. The bottom tab bar stays at 5 items.
- **Top-bar streak chip:** shows the game streak when it is longer than the helping streak (or tap opens
  Games).
- Glass cards, lucide icons, mono numbers, the existing buttons, per DESIGN_GUIDE.md. Built at 375 px,
  checked at 414 px, no sideways scroll.

## SDG wheel (About page)

An SVG wheel of the 17 goals in their official colours, numbers on the segments, spinning slowly
(about one turn a minute; it keeps turning with reduced motion on, per the owner's motion rule; hover or
focus pauses it). The goals Haatmilao serves (4, 5, 8, 10, 11, 13) are full colour; the others are
faded. The Haatmilao logo sits in the middle. Drawn by us (no UN logo file), so it is free to use.
The existing list of goals stays under the wheel.

## Remove the blob

Delete `ThemeLens.tsx`, `src/lib/lens.ts`, the lens tests (the orbit tests in the same file move to their
own file), the lens CSS in `welcome.css`, the lens copy in `Landing.tsx`, and the `isMirror` / copy code
that existed only for it. The rest of the welcome page (ring, logo flight, sign-in morph) stays.

## Smaller rounded map

Nearby map on phones: about 26% of the screen height (was 38%), page-edge margins, 16 px rounded
corners. Tablets get the same rounded card; the laptop list + map split keeps its height but rounded.

## Data

Migration `games.sql`:

- `game_plays (user_id, game, day, score, won, points, answer jsonb, created_at)`, unique
  `(user_id, game, day)`. Read: own rows only.
- `game_points (user_id, day, kind, points, note, created_at)`: `visit`, `play`, `milestone`.
- `game_badges (user_id, badge, earned_at)`, unique `(user_id, badge)`. Read: own rows only.
- `credit_ledger.kind` gains `game_streak`.
- `record_game_play(...)` (service role only, called by the Edge Function): stores the play and points,
  works out the streak, pays milestones, badges and the capped credit, returns what changed.
- `daily_checkin()`, `my_game_summary()`, `game_leaderboard(circle)` for signed-in users.
- SQL test file, rolled back, checks: one scored play per game per day, the credit cap, milestones paid
  once per run, leaderboard only for members, nobody can call `record_game_play` directly.

Edge Function `games`: POST `{ game, answer }` → checks the sign-in, rebuilds today's puzzle, scores the
answer, calls `record_game_play`, returns the result. 60 calls/hour per user.

## Left to the builder

Exact colours of route lines, card art for each game, animation timings, the Safe or Not? scenario
texts and the How Far? place list (real places, checked coordinates), wording of tips.
