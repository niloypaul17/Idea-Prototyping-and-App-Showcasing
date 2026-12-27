# Tours + polish (3 Dec 2026, owner said "just build it")

## Owner's asks
1. Haatmilao AI opening = a water drop falling into still water: rings spread out, then the panel.
2. Tour planning: make a tour group in the app, plan the trip together. Everyone earns credits for a
   completed tour. Everything free.
3. Log out / delete account: app blurs, the big animated logo comes to the middle with "Logging out…" /
   "Deleting account…", then the welcome page appears and the logo glides up to its place.
4. In-app glass clearer and less foggy, background less blurry, everything still readable.
5. Organised, simple, premium: not too much going on.

## Calls made (owner chose "middle" scope by saying "just build it")
- Tour = title, destination, dates, meeting point (map), invite link/code.
  Tabs: Plan (day-by-day items with times), Checklist (who brings what), Costs (who paid what, split
  evenly, "who pays whom"), People. No group chat, no polls (time).
- Costs are notes only: nobody pays through the app (the app's rule: time credits, never money).
- Credits: +2 each, paid by the database (`confirm_tour_done`) when: the end date has passed (Dhaka),
  the tour has 3+ members, more than half confirmed "we did it". Only members who joined before the
  start date and confirmed are paid; at most one tour reward per person per 30 days; once per tour
  (unique index). Late confirmers are paid too.
- Only members see a tour (RLS). Join only with the invite code (`join_tour`), max 30 people.
- Home: fewer tiles. Quick actions = Ask, Map, Tours, Haatmilao AI. The ring stays.

## Files
- supabase/migrations/20261205090000_tours.sql + tests/sql/tours.test.sql (rolled back)
- src/lib/tours.ts (settle-up maths, tour phase) + tests/tours.test.ts
- src/pages/Tours.tsx (list, new, join), src/pages/Tour.tsx (one tour)
- src/components/LeaveOverlay.tsx (log-out / delete animation), Assistant water drop, index.css glass
