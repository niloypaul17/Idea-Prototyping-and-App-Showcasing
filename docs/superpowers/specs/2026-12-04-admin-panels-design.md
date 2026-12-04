# Admin panels (circle admin + main admin) and privacy: design

Date: 4 Dec 2026. Owner approved in conversation ("looks right, go ahead").

## Why

Haatmilao has strangers meeting and handing things over, so judges will ask what happens when someone
misuses it. `planning/IDEA.md` already promises report, block, a moderation queue and a circle admin panel.
The owner also wants a main admin for the two team members, to see everyone and everything and ban people.
And it must keep people's private details private: each person sees only their own private information.

## Goals

1. **Report**: any member reports a post, chat message, listing, tour, place question or person, with a reason.
2. **Block**: anyone blocks someone for themselves; they then stop seeing each other's posts.
3. **Circle admin** (role `admin` in `circle_members`, already given to a circle's creator):
   reports queue for their circle (hide the item or dismiss), members (remove, make admin),
   announcements shown on Home, and the circle's numbers (helps, credits moved, open asks, most needed).
4. **Main admin** (Arnob Sarker Supta, Niloy Paul): overview numbers, every user, every circle, every report,
   ban and unban, a notice everyone sees on Home, delete a circle.
5. **Privacy**: nobody, admins included, sees another person's private details through the app.

## Non-goals

Disaster mode, needs heatmap (roadmap slide). Editing other people's content. Reading anyone's chats.
Changing anyone's credits by hand. A separate admin website or login.

## Anti-goals (failure even if it works)

- An admin screen that shows emails, exact locations, trips, chats, gender, CVs or credit balances.
- Admin rights checked only in the app (a hidden button), not in the database.
- An admin locking out the other main admin or themselves.

## Approach

One sensible way, built on what the app already uses: Postgres tables with row level security and
`security definer` functions in a new migration, a free Supabase Edge Function only for the part that needs
the server key (ban/unban), and new React screens in the same app. Rejected: a separate admin app (second
login and deploy, more to explain in Q&A); using the Supabase dashboard as the "panel" (not in the app,
shows every private column).

## Decided

**Who is a main admin.** A table `app_admins(email)`; `is_app_admin()` compares the signed-in email.
For now it holds two demo accounts, `arnob.admin@haatmilao.test` and `niloy.admin@haatmilao.test`, created by
the seed script with the demo password. The owner will give the real emails later: one SQL insert swaps them.

**How they get there.** Normal sign-in. Main admins see an **Admin** item in the sidebar and in Settings,
opening `/admin`. Circle admins see **Manage circle** under Circles in Settings, opening `/circle-admin`.
Anyone else who opens those paths is sent Home, and the database refuses their calls anyway.

**What a report shares.** Reporting copies only the reported words (the post, message, listing or question
text, at most 600 characters) into the report, so admins act on that and never open the chat itself.
Circle reports go to that circle's admins and the main admins; reports with no circle (a person, a tour,
a listing) go to main admins only. A reporter sees their own reports and their status.

**What admins see about a person.** Name, verified badge, joined date, circles, helps given, rating,
their posts' titles, and reports about them. Never: email, credits balance or ledger, exact locations,
trips, chats, gender, CVs, AI requests.

**Hide.** A hidden post, message or place question stays visible only to its author (marked "hidden by
an admin"); a hidden open post is also closed. A hidden listing stops being active.

**Ban.** The Edge Function `admin-ban` checks the caller is a main admin, refuses self and other main
admins, sets a Supabase Auth ban (or lifts it), and records it in a private `bans` table (the banned
person and main admins only). A banned person's open posts are closed and hidden, and the app shows them
a "your account is suspended" screen. Their current sign-in can last up to an hour; the app screen covers that.

**Privacy fixes found while designing.** Every signed-in person can read every profile's `credits`
balance today (`profiles` is readable by all and `PostDetail` loads `select('*')`). Fix: others can read
only the public profile columns; my own balance comes from `my_credits()`. The other tables were checked:
chats, exact spots, trips, presence, private details, CVs and AI requests are already owner/participant only.

## Left to the builder

Exact screen layout (follow `planning/DESIGN_GUIDE.md`, mobile-first, clear glass), wording of reasons,
the numbers on the overview, and where on Home the announcement and notice sit.
