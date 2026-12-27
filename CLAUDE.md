# Project rules for Claude

**Haatmilao**: a real-life peer-help app, built for real users. No fixed deadline: ship in small, safe steps.

## Always

- **100% free.** Only free, open-source tools and free tiers. If something needs a card or a paid plan, stop, say so, and suggest a free alternative.
- Read `planning/STATUS.md`, `planning/IDEA.md`, `planning/PROJECT_DETAILS.md` and `planning/ROADMAP.md` at the start of a session. Record new decisions in the decisions log in `PROJECT_DETAILS.md`.
- Keep track of everything: after every big change (feature, deploy, fix, new account or decision), update `planning/STATUS.md`, tick `planning/ROADMAP.md` and refresh `planning/TOMORROWS_PROMPT.txt`, not only at "stop for the day".
- **Handoff:** read `planning/HANDOFF.md` first in every session and update it after every step (goal, where we are now, files we are working on, what changed, what failed, what comes next).
- Commit as Arnob-HRes (the global git identity). Don't add a repo-local user.name/email. Always `git pull` before starting work and again right before pushing (the repo gets updates from other sessions). Ask before pushing.
- Never put API keys in client code or commits. Gemini/Groq keys are Supabase Edge Function secrets only.
- Keep code simple and commented where useful: the user must be able to explain every file.
- Run `npm run build` after each step and fix errors.

## Design

- Follow `planning/DESIGN_GUIDE.md`. Mobile-first at 375–414px, no horizontal scroll, bottom navigation.
- Run the `/unslop` skill on each screen once it is built, so nothing looks AI-generated.
- Make the logo with the `/logo-design:logo-design` skill (name: Haatmilao).

## Skills (all free: Superpowers and ECC are MIT, run locally, no paid service)

Superpowers (all 15 skills) is on for every project. ECC (`ecc@synced`, v2.2.3) is on for this project only,
in `.claude/settings.local.json`, with its hooks **off** (only skills and commands).

How we work, in order:

1. **New feature or change** → `superpowers:brainstorming` (keep it short; the idea is in `planning/IDEA.md`).
2. **Before coding** → `superpowers:writing-plans`. Save plans in `planning/plans/YYYY-MM-DD-<feature>.md`.
3. **Building** → `superpowers:executing-plans`; `superpowers:test-driven-development` for logic that can be tested
   (Postgres functions, matching, credits, the AI writer's parsing); `superpowers:dispatching-parallel-agents` /
   `superpowers:subagent-driven-development` only when the user asks for agents.
4. **Bugs** → `superpowers:systematic-debugging` first, no guessing.
5. **Before saying "done"** → `superpowers:verification-before-completion` (run `npm run build`, check the app at 375 and 414 px).
6. **Review** → `superpowers:requesting-code-review`; when given feedback, `superpowers:receiving-code-review`.
7. **Branches** → work stays on `main` (small team); `using-git-worktrees` / `finishing-a-development-branch` only if the user asks for a branch.
8. **Repeated workflow** (stop for the day, deploy, re-seed) → `superpowers:writing-skills` to turn it into a project skill in `.claude/skills/`.

ECC skills that fit this stack (React + Vite + TypeScript PWA, Supabase Postgres, Gemini/Groq, Bangla):
`react-patterns`, `react-performance`, `react-testing`, `typescript-patterns`, `vite-patterns`, `frontend-patterns`,
`frontend-a11y`, `accessibility`, `make-interfaces-feel-better`, `postgres-patterns`, `database-migrations`,
`api-design`, `error-handling`, `security-review`, `security-scan`, `e2e-testing`, `browser-qa`, `verification-loop`,
`tdd-workflow`, `deployment-patterns`, `bengali-nlp`, `cost-aware-llm-pipeline` (stay inside free AI limits),
`eval-harness` / `ai-regression-testing` (AI accuracy numbers), `search-first`, `frontend-slides` (pitch deck, if needed).

**Don't use** ECC skills that need a paid account or API: `exa-search`, `fal-ai-media`, `x-api`, `videodb`,
`agent-payment-x402`, `roundhouse-x402`, `council-multi-model`, `deepseek-harness-setup`, `mailtrap-email-integration`,
`jira-integration`, `ecc-tools-cost-audit`. If a skill asks for a key, card or paid plan: stop and say so.

## "Stop for the day"

When the user says "stop for the day" (or similar):

1. Add today's entry at the top of `planning/DAILY_LOG.md` (done, not done, notes).
2. Tick finished items in `planning/ROADMAP.md`; move unfinished ones to the next day.
3. Update `planning/PROJECT_DETAILS.md` (fields, accounts, decisions).
4. Rewrite `planning/TOMORROWS_PROMPT.txt` for the next day: date, where we are, the next day's goals, the user's manual to-dos.
5. Commit the planning changes. Pull, then ask before pushing.
6. Tell the user it's saved and show the path to `TOMORROWS_PROMPT.txt`.

Keep doing this at the end of every working day.
