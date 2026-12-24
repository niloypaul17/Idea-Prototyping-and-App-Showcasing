# Set up Haatmilao on another computer

Follow this from top to bottom. It takes about 15 minutes for **Way A** and about an hour for **Way B**.

| | Way A: work on the same app | Way B: your own separate copy |
| --- | --- | --- |
| For | a teammate who changes the live app | trying things without touching real users |
| Database | the live one (**real people's data**) | your own free Supabase project |
| You need from the owner | access to the repository, the two values of step 3 | nothing |

Everything used here is free and needs no payment card.

## 1. Install the tools (both ways)

1. **Node.js 22 or newer** (the project is developed on 26): https://nodejs.org, take the LTS version.
2. **Git**: https://git-scm.com.
3. **Google Chrome** (or Edge), only for the browser checks.
4. An editor, for example VS Code.

Check in a terminal: `node -v` shows v22 or higher, `git --version` shows a version.

## 2. Get the code (both ways)

```bash
git clone <the address of this repository>
cd <the folder it made>
npm install
```

Set your own name for commits: `git config user.name "Your name"` and `git config user.email "you@example.com"`.

## 3. Connect the app

Make the settings file:

```bash
cp .env.example .env.local          # Windows PowerShell: Copy-Item .env.example .env.local
```

Open `.env.local` and fill in two values:

| Name | Where it comes from |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase dashboard, your project, Project Settings, API |
| `VITE_SUPABASE_ANON_KEY` | the same page: the **publishable** (or "anon public") key |

- **Way A:** ask the owner for these two values, in a private message.
- **Way B:** do step 6 first, then use the values of your own project.

Never put any other key here. The service key, the AI keys and the email password stay in Supabase. `.env.local` is
ignored by git: keep it that way.

## 4. Start it

```bash
npm run dev
```

Open http://localhost:5173. In Way A you see the live data, so what you post is seen by real people: choose "Only me"
when you test, and delete it afterwards.

To try it on your phone: open the live app, or a preview deployment (step 7). Camera, location and
notifications need an https address, so `http://192.168...` is not enough.

## 5. Check your work before you push

| Command | What it does | Needs |
| --- | --- | --- |
| `npm run build` | types and the finished app in `dist/` | |
| `npm test` | unit tests, and that every text has Bangla | |
| `npm run test:sql` | all database tests on a throwaway database inside Node; the live one is not touched | |
| `npm run lint` | common mistakes (old warnings are known, errors are not allowed) | |
| `node scripts/bn-missing.mjs` | must say "0 texts have no Bangla yet" | |
| `node scripts/wide-check.mjs dist` | every page from 375 to 1920 px, light and dark | Chrome, `DEMO_PASSWORD` |
| `node scripts/e2e-studio.mjs <short video.mp4>` | post looks, swipe, songs, tags, places, story layouts | Chrome, `DEMO_PASSWORD` |
| `node scripts/e2e-posting.mjs` | sending posts in the background: progress, no connection, a closed app | Chrome, `DEMO_PASSWORD` |

The last three open a browser. With 8 GB of memory run one or two at a time: more, and the browser reports "Page crashed".

`DEMO_PASSWORD` is one more line in `.env.local`: the password of the demo accounts (Way A: ask the owner; Way B: choose
one yourself, at least 12 characters). The tests never create accounts by themselves, because that would send emails.

Rules of the code: every text on the screen goes through `t('…')` and gets its Bangla in `src/lib/bn.ts`; database changes
are always a **new** file in `supabase/migrations/`, never an edit of an old one; nothing that needs a paid plan.

Everyday work:

```bash
git pull                 # before you start, and again before you push
# …change, then the checks above…
git add <your files>
git commit -m "feat: what changed"
git push
```

## 6. Way B: your own back end

1. Make a free account and a new project on https://supabase.com. Remember the database password.
2. Connect this folder to it. The *project ref* is the part before `.supabase.co` in its address:

   ```bash
   npx supabase login
   npx supabase link --project-ref <your project ref>
   npx supabase db push
   ```

   The last command makes all tables, rules, file storage and the list of free songs.
3. Replace the live app's address with yours in these places:
   - `supabase/functions/_shared/cors.ts` (`APP_ORIGIN`) and `src/lib/site.ts` (`SITE_URL`): the address of your app
   - `vercel.json`: every `hgvqfpjllyqdpzcursum.supabase.co` becomes your project's address
   - `supabase/config.jsonc`: `site_url` and `additional_redirect_urls`
   - the nightly clean-up. Run this in the Supabase SQL editor, with your own address:

     ```sql
     select cron.schedule('clean-up', '17 21 * * *',
       $$select net.http_post(url := 'https://<your project ref>.supabase.co/functions/v1/clean-up', body := '{}'::jsonb)$$);
     ```
4. Secrets for the server functions (Supabase dashboard, Edge Functions, Secrets, or `npx supabase secrets set NAME=value`):

   | Secret | For | Where to get it free |
   | --- | --- | --- |
   | `GEMINI_API_KEY` | the AI, and the safety check of posts and stories | https://aistudio.google.com |
   | `GROQ_API_KEY` | voice typing, and the AI's second choice | https://console.groq.com |
   | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | notifications | `npx web-push generate-vapid-keys`; the subject is `mailto:` and your address; put the public key in `src/lib/push.ts` too |
   | `CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_API_TOKEN` | calls through strict networks | optional |
   | `VT_API_KEY` | virus check of uploaded games | optional, https://www.virustotal.com |

   Supabase adds its own `SUPABASE_…` values by itself.
5. Put the functions online:

   ```bash
   npx supabase functions deploy --no-verify-jwt --use-api
   ```

   (They check the sign-in themselves, that is why `--no-verify-jwt` is right here.)
6. Sign-in emails. For a private test turn **off** "Confirm email" in the dashboard (Authentication, Sign In / Providers,
   Email). For real users set up SMTP as described in `supabase/config.jsonc`.
7. Demo people and demo posts: add `DEMO_PASSWORD=…` to `.env.local`, then

   ```bash
   # macOS, Linux, Git Bash                      # Windows PowerShell
   ALLOW_TEST_SIGNUP=1 node scripts/seed-demo.mjs   # $env:ALLOW_TEST_SIGNUP='1'; node scripts/seed-demo.mjs
   ```

   Only with "Confirm email" off, and only on your own project: otherwise it sends real emails.
8. Registration is closed on purpose (`supabase/migrations/20261225090000_registration_closed_again.sql` says how to open it).

## 7. Put it online

The live app runs on Vercel's free plan (for non-commercial use).

1. `npx vercel login`, then `npx vercel link` (Way A: the owner must first add you to the project).
2. Once per project: in Vercel, Settings, Environment Variables, add the two `VITE_…` values of step 3.
3. `npx vercel deploy` makes a preview address; `npx vercel deploy --prod` changes the live app.

Order when a change has several parts: database first (`npx supabase db push`), then functions, then the app.

## 8. Where things are

| Folder | What is in it |
| --- | --- |
| `src/pages`, `src/components` | screens and their parts |
| `src/lib` | everything without a screen: data, texts, media, maps, encryption |
| `src/components/feed` | posts and stories; `MediaLook.tsx` draws the looks, `StoryEditor.tsx` the story editor |
| `src/lib/shapes.ts` | the shapes of the photo layouts, used by posts and stories |
| `supabase/migrations` | the database, in order |
| `supabase/functions` | server functions |
| `supabase/kb` | what Haatmilao AI knows (`npm run kb`, deploy `kb-sync`, then `node scripts/kb-sync.mjs`) |
| `scripts` | checks and helpers; the first lines of each say how to run it |
| `tests`, `tests/sql` | unit tests and database tests |

**Not in git:** the owner's plans and notes (`planning/`, `CLAUDE.md`) and `.env.local`. Ask the owner if you need them.

## 9. When something does not work

| You see | Do this |
| --- | --- |
| A white page, or "supabaseUrl is required" | `.env.local` is missing or empty; fill it in and start `npm run dev` again |
| "Registration is closed" | right: sign in with a demo account, or let the owner add your address |
| `DEMO_PASSWORD is missing` | see step 5 |
| An AI answer fails on your own copy | the secrets of step 6.4 are missing, or the address in `cors.ts` is still the old one |
| `npm install` complains about the Node version | install the newest LTS from nodejs.org |
| A song does not play | its file was renamed or removed at Wikimedia Commons; the post keeps working without it |

## Music and pictures: what may be used

- Songs come only from the list in the database (`songs`): public domain, CC0 or CC BY files of Wikimedia Commons. It is
  made by `scripts/songs.mjs`, which also leaves out covers of tunes that are still protected. Do not add film or pop
  songs, nor files with NC, ND or SA in their licence.
- The app must always show the title, the artist and the licence of a song.
- Icons are Lucide (ISC). Layout shapes, looks, reactions and stickers are drawn by this project.
