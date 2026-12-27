# Plan: security scans, phone design pass, anti-cheat (6 Dec 2026)

Owner's answers (5 Dec, late): design ideas 1-7 all; anti-cheat 1, 2, 4, 5; bottom bar "C" (mix of
Instagram/Facebook); install the free security tools; keep the welcome background that follows the mouse.
Rules: free and safe only, no purple, few pills, no emoji icons, no em dashes, no fake numbers, no hype copy.

## A. Security (free tools, run on this PC only)

1. Install: Gitleaks + Trivy (winget), Semgrep CE (pip, `--metrics=off`), OWASP ZAP (winget). No Bandit or
   pip-audit (no Python in the project).
2. `scripts/security-scan.mjs` + `npm run security`: npm audit, Gitleaks (files + git history), Semgrep
   (public rule packs, code never uploaded), Trivy (packages + config), ZAP baseline (passive) only against
   `http://localhost:4173` when the owner has `npm run preview` running. Raw output in `security-reports/`
   (git-ignored).
3. Manual review: RLS, storage buckets, every Edge Function (token check, admin check, limits, CORS), AI
   safety layers, headers, auth limits.
4. Report `docs/security/REPORT.md`: name, severity, file/endpoint, evidence, impact, fix, status.
5. Fixes to security-sensitive code are shown to the owner first. Re-run scans + tests after.

## B. Pages and craft

1. Split `/terms` into `/privacy` (Privacy policy) and `/terms` (Terms and conditions); link both from
   the testing popup, About, Settings.
2. Pill buttons get normal corners (radius 10-12); avatars, dots and progress bars stay round.
3. Rating star text "★" becomes the lucide Star icon.

## C. Phone layout (ideas 1-7 + bar C)

1. Calmer background shapes inside the app (fewer, fainter).
2. Top bar: logo + Active now + AI only; Quick scan moves into Ask.
3. Home: 4 large labelled tiles instead of the feature ring on phones.
4. Less mono font (keep it for codes, credits, ETAs only).
5. One card style; every map rounded the same (16 px).
6. The + button is labelled "Ask".
7. Shorter text on every screen.
8. Bottom bar C: full-width solid bar (not floating), icon + short label, outline icon becomes filled and
   green when selected, Profile tab shows your photo/initial, red dot on Profile when something is active,
   bar hides while scrolling down and returns when scrolling up.

## D. Games anti-cheat (1, 2, 4, 5)

1. Safe or Not?: the app never holds the answers. `games` gets `op: 'puzzle'` (cards without `safe`/`tip`)
   and `op: 'reveal'` (one card at a time; today's answer is saved before the reveal and can't change).
   The score uses the saved answers. Practice plays use a random server seed (never today's).
   How Far?: each guess is saved on the server before its distance shows; the score uses the saved
   guesses. (The pins are on the map, so a script can still work out distances; noted in the report.)
   Table `game_progress` (service role only).
2. Handshake Beat: `op: 'start'` stores the start time; a scored play is refused if less real time passed
   than the song lasts, or if the taps are too perfect (spread of tap offsets under 5 ms over 10+ hits).
4. Watch list in the main admin panel: people with 5+ days in a row where every scored play was full marks
   (at least 3 plays that day).
5. Credit cap (one per 7 days) unchanged.
Tests first for the pure parts (spread check, practice seed rule, watch-list SQL).

## E. Main icon

New concept round with `/logo-design:logo-design` next to the current "Linked codes"; owner picks.

## Order

A1-A2 (scans run while coding) -> B -> C -> D -> A3-A5 -> E -> build, tests, 375/414 checks, deploy, push,
planning files.
