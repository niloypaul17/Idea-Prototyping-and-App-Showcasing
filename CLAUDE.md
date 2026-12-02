# Project rules for Claude

**Haatmilao**: competition app for JARVIS 5.0 (Track 3) and ICRPSET 2026. Deadline: 11:59 PM, 8 Dec 2026.

## Always

- **100% free.** Only free, open-source tools and free tiers. If something needs a card or a paid plan, stop, say so, and suggest a free alternative.
- Read `planning/STATUS.md`, `planning/IDEA.md`, `planning/PROJECT_DETAILS.md` and `planning/ROADMAP.md` at the start of a session. Record new decisions in the decisions log in `PROJECT_DETAILS.md`.
- Keep track of everything: after every big change (feature, deploy, fix, new account or decision), update `planning/STATUS.md`, tick `planning/ROADMAP.md` and refresh `planning/TOMORROWS_PROMPT.txt`, not only at "stop for the day".
- Commit as Arnob-HRes (the global git identity). Don't add a repo-local user.name/email. Always `git pull` before starting work and again right before pushing (the repo gets updates from other sessions). Ask before pushing.
- Never put API keys in client code or commits. Gemini/Groq keys are Supabase Edge Function secrets only.
- Keep code simple and commented where useful: the user must explain every file in Q&A.
- Run `npm run build` after each step and fix errors.

## Design

- Follow `planning/DESIGN_GUIDE.md`. Mobile-first at 375–414px, no horizontal scroll, bottom navigation.
- Run the `/unslop` skill on each screen once it is built, so nothing looks AI-generated.
- Make the logo with the `/logo-design:logo-design` skill (name: Haatmilao).

## "Stop for the day"

When the user says "stop for the day" (or similar):

1. Add today's entry at the top of `planning/DAILY_LOG.md` (done, not done, notes).
2. Tick finished items in `planning/ROADMAP.md`; move unfinished ones to the next day.
3. Update `planning/PROJECT_DETAILS.md` (fields, accounts, decisions).
4. Rewrite `planning/TOMORROWS_PROMPT.txt` for the next day: date, days left, where we are, the next day's goals, the user's manual to-dos.
5. Commit the planning changes. Pull, then ask before pushing.
6. Tell the user it's saved and show the path to `TOMORROWS_PROMPT.txt`.

Keep doing this every day until the project is built and submitted.
