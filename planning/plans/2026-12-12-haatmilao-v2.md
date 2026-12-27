# Haatmilao v2: safety first, Kudos instead of credits, RAG, AI in every feature

## Context
The competition deadline is gone; Haatmilao is now for real use. The owner's five asks:
1. Credits are boring, so replace them.
2. Stop theft in Relay Chain (an item carried by a stranger).
3. Stop a stranger who accepts a request from learning the requester's address (worst case: a woman asking for help).
4. Add RAG to Haatmilao AI.
5. Make every feature use Haatmilao AI, securely.

Constraints: 100% free, safe, few tokens. Owner decisions (asked): Kudos + trust levels replace credits; relay is trust-gated with proof; build in phases, safety first.

## What the code does today (found while exploring)
- **Address leak:** `accept_post()` makes the helper a participant at once; policy "Only the author and the matched partner see the exact spot" on `post_locations` (core.sql:667) then shows the exact pin and `PostDetail.tsx:43` loads it. No trust check, no requester consent.
- **Relay:** `relay_hops`, `relay_codes`, `relay_handover_code/confirm` (relay.sql) move the item by 6-digit QR. Carrier is paid on scan. Nothing records WHAT the item is or its condition, no photo, no dispute, no theft report. If a carrier keeps the item, requester only loses the held credits.
- **Credits:** `profiles.credits`, `credit_ledger` (kinds welcome/hold/refund/earn/streak/tour/game…), escrow in `accept_post`, `confirm_handshake`, `cancel_post`, relay confirm, streak bonus, tours, games, Wallet page. About 358 mentions in 71 files.
- **AI:** `ai-assistant` (418 lines) stuffs a ~5k-token "WHAT HAATMILAO HAS" system prompt into every call; 5-layer guard in `_shared/assistant-guard.ts`; `_shared/llm.ts` has Gemini (3 models) + Groq fallback; 20 questions/hour; `ai_requests` log + `ai_flags` admin inbox; `ai-writer` for asks; `relay-plan`; tours AI mode.
- Reusable: `report_content`, `block_user`, `is_blocked_between`, `ai_flags`, `app_admins`, rating tables, women-only private gender field (Route Twins), E2EE `e2ee.ts`, private chat-photo bucket, `ai_cache_lookup`, `tests/sql/*.test.sql` pattern (rolled back).

## Phase 1: Safety (address privacy + theft)
**1a. Address Vault (migration `..._address_vault.sql`)**
- New table `spot_grants(post_id, viewer_id, expires_at, revoked)`. Change the `post_locations` policy: the author always; a helper only with a live grant. `accept_post` no longer exposes the spot.
- Default flow: requester picks a **public meet point** (campus gate, shop, library, bd_places) when asking; helper sees only the blurred area (`approx_lat/lng` already exists) + the meet point. Exact home/hostel address is released only by the requester tapping "Share exact spot" for one helper, and only if that helper's Trust Level is Known or higher. Auto-expires 1 h after done/cancel; one-tap "Hide it again".
- "Women only helpers" switch on an Ask (reuse the private gender check from Route Twins): only women can accept. Block/report buttons visible on the accept screen.
- Chat nudge: reuse `PERSONAL` regex from `assistant-guard.ts` in a client check; warn before a phone number or address goes into post chat.
- Files: new migration; `src/pages/PostDetail.tsx` (spot loading, Share/Hide buttons), `src/pages/NewPost.tsx` (meet point picker, women-only toggle), `src/components/PostCard.tsx`, `src/types/index.ts`, `tests/sql/address_vault.test.sql`.

**1b. Relay theft protection (migration `..._relay_safety.sql`)**
- Item declaration at "Plan the relay": description, **photo** (private bucket, like chat photos), banned list (cash, phone, documents, medicine, valuables) checked client + `store_relay_plan`, low declared-value cap. AI risk check (Phase 4) is advisory only; the DB rule is the real gate.
- Only **Trusted** members can carry (see Phase 2); `relay-plan` function filters candidates by trust level (`supabase/functions/relay-plan/index.ts`, `_shared/relay.ts`).
- Every handover needs QR + receiver's "condition OK" with a photo (`relay_handover_confirm` gets a photo path and a condition flag). A "not OK" answer opens a dispute instead of paying.
- `report_theft(p_post, p_note)`: freezes the relay (status `disputed`), flags the current holder, writes to `reports` + `ai_flags`/Admin inbox, auto-suspends the carrier pending admin review; strikes lower Trust Level, repeat = ban (`admin-ban` function exists).
- Honest copy: Haatmilao cannot refund goods. State it in the relay panel and Terms; stop calling it "insurance".
- Files: `RelayPanel.tsx`, `MyRelays.tsx`, `relay.sql` follow-up migration, `Terms.tsx`, `tests/sql/relay_safety.test.sql`, `tests/relay.test.ts`.

## Phase 2: Kudos + Trust Levels replace credits
- **Kudos:** after each completed help, the receiver gives a thank-you card (sticker + optional short note, AI can draft it). Kudos show on the profile; weekly circle Kudos board next to the games board; badges; the one-streak stays but pays Kudos/badges, not credits. Nothing to spend or farm.
- **Trust Level** (server-computed, never client): New, Known, Trusted, Guardian from verified email, account age, completed helps, ratings, unresolved reports/strikes. It gates safety features: sharing exact spot (Known+), carrying relays (Trusted+), moderating (Guardian). Show it plainly with "what unlocks next".
- **DB:** new `kudos` and `trust` data (table `kudos_ledger`, function `trust_level(user)`); stop writing `credit_ledger`; drop the balance checks in `accept_post`, `confirm_handshake`, `cancel_post`, `relay_handover_confirm`, `award_help_bonus`, tours, `record_game_play`. Keep old tables and history (nothing deleted). Owner must OK the live `db push`.
- **App:** Wallet page becomes "Kudos & trust" (`src/pages/Wallet.tsx`, `StreakCard.tsx`, `featureCards.tsx`, `PostCard.tsx`, `NewPost.tsx`, `Dashboard.tsx`, `About.tsx`, `Terms.tsx`, `Privacy.tsx`, `src/lib/streak.ts`, `src/hooks/useStreak.ts`, `gameStreak.ts`). Pattern: replace "credits" wording/logic; `posts.credits` stays as a hidden "effort" size.
- **AI text:** rewrite the credits lines in `ai-assistant` prompt and `ai-writer` (stop asking it for credits), update `assistant-guard.ts` text.
- Tests: `tests/sql/kudos_trust.test.sql`, update `streak.test.ts`, `tours.test.ts`, `games` tests.

## Phase 3: RAG for Haatmilao AI (also cuts tokens)
- **Store:** pgvector in Supabase (free). `kb_chunks(id, source, lang, title, body, embedding vector(768), tsv)` with an HNSW index; read through RPC `match_kb(query_embedding, query_text, k)` (vector + keyword fallback, so it still answers if the embedding call fails). Read-only to users.
- **Source of truth:** move the big "WHAT HAATMILAO HAS" block out of the prompt into `supabase/kb/*.md` (features, safety rules, FAQ, Bangladesh places, Bangla/Banglish phrasings). Script `scripts/build-kb.mjs` chunks (~150-250 tokens), embeds with Gemini `gemini-embedding-001` (free tier, 768 dims) and upserts with the service role; run locally by the owner. Chunks are re-embedded only when their hash changes.
- **At question time (`ai-assistant`):** embed the question (cache by hash via the existing cache), take top 4 chunks, put them in the prompt inside clear delimiters, keep a short fixed system prompt (~400 tokens). Expected input falls from ~5k to ~1k tokens per call. Retrieved text is untrusted: pass it through the input filter at ingest, mark it as reference only, and the existing output guard stays.
- **Live data RAG (private, RLS-safe):** retrieve with the user's own client (RLS), never service role: my open circle posts, my tours, Opportunities. Never retrieve `post_locations`, DOB, phone, CV or other people's private fields.
- Evaluation: extend `scripts/eval-assistant.mjs` with RAG cases and print tokens before/after; keep 24/24 plus new cases.

## Phase 4: Haatmilao AI in every feature, securely
One door instead of many: extend `ai-assistant` with an allow-listed `task` field (not a free chat), all sharing the same 5-layer guard, per-user hourly budget and `ai_requests` log. Each task has: a tiny prompt, a JSON schema, `maxOutputTokens` 150-300, a cache, a non-AI fallback, and a "data diet" (what it may see). AI only drafts or suggests; the person confirms; the database still enforces every rule.

| Feature | AI task |
|---|---|
| Ask | writer (exists) + "risk check": flags addresses/phone numbers in the text, suggests a public meet point |
| Nearby / On the way | one-line "why this fits you" over existing `suggest_helpers` ranking (ranking stays SQL) |
| Relay | item risk check (advisory), suggests handover points |
| Chat | translate Bangla/English, scam and address-sharing nudge, suggested replies |
| Kudos | draft a thank-you card |
| Opportunities | CV-to-job fit tip, cover note draft (CV only if the person attaches it) |
| Spare minutes | answers quick place questions with RAG |
| Tours | exists; add RAG over the tour |
| Games | no AI at play time (server-scored); optional explanation after the first play |
| Safety | explain Trust Levels and what to do when something feels wrong |

Token and free-tier control: Gemini flash-lite for small tasks, flash for planning; cache by input hash; skip AI when rules suffice (ranking, matching, scoring); Groq fallback stays; keep the 400-character input cap; shared hourly budget plus a daily cap per task.

## Order of work and how we work
1. Phase 1 -> 2 -> 3 -> 4; each phase ends with build, tests, then deploy (owner runs function deploys and approves `db push`; no email-sending tests; AI helper stays at 20/h).
2. Per `CLAUDE.md`: save this plan as `planning/plans/2026-12-12-haatmilao-v2.md`, record decisions in `PROJECT_DETAILS.md`, update `STATUS.md`/`ROADMAP.md`/`TOMORROWS_PROMPT.txt`, run `/unslop` on each changed screen, use TDD for SQL/guard logic.
3. Call the advisor before each phase's approach is fixed and before calling a phase done.

## Verification
- `npm run build`, `npm test` (existing 170+ tests plus new), `npm run lint`.
- New SQL tests, each run as `npx supabase db query --remote --yes -f tests/sql/<name>.test.sql` (rolled back; no ERROR = pass): address vault (helper cannot read spot without grant or with low trust; grant expires; women-only), relay safety (non-Trusted cannot carry; banned item rejected; dispute freezes), kudos/trust.
- E2E scripts in the style of `scripts/e2e-relay.mjs`: a stranger accepts and cannot see the spot; theft report freezes the relay and appears in the Admin inbox.
- AI: extended `scripts/eval-assistant.mjs` (RAG cases, injection attempts via a poisoned KB chunk, token counts); check `ai_requests` for tokens and latency.
- Screens at 375 and 414 px (`scripts/screenshots.mjs`), no sideways scroll; security scan `npm run security`.
- Rollback: migrations are additive; old credit tables stay.

## Open points for the owner during execution
- Exact thresholds (Trust Level cut-offs, relay value cap) will start conservative and be adjustable in one SQL function.
- A real-world limit stays: the app cannot recover stolen goods; it can deter, prove, freeze and ban.
