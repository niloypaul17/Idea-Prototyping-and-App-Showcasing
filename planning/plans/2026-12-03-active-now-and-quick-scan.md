# Active now + Quick scan (3 Dec 2026)

Owner asked for two easy-to-find buttons on every device:
1. **Active now**: tours you are in, helps and relays in progress, in one place.
2. **Quick scan**: requests near where you are right now, even outside your circles, so you can help or
   get help anywhere.

Owner's choices: Quick scan shows only requests whose author chose "also show to people nearby outside
my circle" (on by default for urgent / blood), plus your own circles' requests. Buttons go on Home
(big) and in the phone top bar and the laptop sidebar (small).

Free: one new migration and new screens. No new service, package or key.

## Database (migration `20261205100000_quick_scan.sql`, test `tests/sql/quick_scan.test.sql`)

- `posts.open_nearby boolean default false`.
- Visibility: members of the circle, the author and the matched partner, **or** anyone signed in while
  an `open_nearby` post is still open. Existing posts stay circle-only.
- `accept_post`: also allowed for `open_nearby` posts (the helper may come from another circle). The exact
  spot still goes only to the matched partner (`is_participant`, unchanged).
- `set_open_nearby(post, on)`: the author switches it while the post is open.
- `quick_scan(lat, lng, radius_m)`: open, unexpired posts in a box round the point, not mine, as the
  caller is allowed to see them (security invoker, so the rules above decide). Radius 200 m–10 km.

## App

- Ask (NewPost): switch "Also show to people nearby outside my circle", on by default for urgent /
  blood until the person changes it; saved with `set_open_nearby` after `create_post`.
- `/scan` Quick scan: your location, distance chips (500 m, 1 km, 2 km, 5 km), list nearest first
  (urgent first), "Outside your circles" tag, empty state with "Ask for help here".
- `/active` Active now: Helps in progress, Relay legs you carry, Tours (on now / upcoming), each a link.
  `useActive()` gives the list and the count (badge).
- Buttons: two big cards at the top of Home; icon buttons with a badge in the phone top bar; two rows at
  the top of the laptop sidebar.
- AI assistant: knows both pages and may open them (needs the function redeployed by the owner).

## Order

1. SQL test first, then the migration. The owner runs `npx supabase db push` and the SQL test.
2. `lib/active.ts` (pure, tested) to sort and label tours and items, then `useActive`.
3. Pages, buttons, NewPost switch. Build, test, deploy, commit, push, planning files.
