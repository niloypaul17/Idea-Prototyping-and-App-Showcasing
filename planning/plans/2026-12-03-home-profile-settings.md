# Calmer Home, Profile + Settings, streak history, slimmer sidebar (3 Dec 2026)

Owner asked: Home repeats things (Open near you, Map and Nearby now all open the map); "Me" should be
called Profile; a Settings tab for sign out, delete account, updating your information, appearance and
other settings; the streak can't be seen on Credits; a thinner, more premium sidebar in a sensible order;
everything free.

All UI only: no new service, package or key. Free.

## Steps

1. **Streak history (TDD).** `streakHistory(helpDays, today, weeks)` in `src/lib/streak.ts`: a
   Monday-to-Sunday grid of the last N weeks, total helping days, best run. Test in `tests/streak.test.ts`
   first. `useStreak` loads 90 days and also returns the raw days.
2. **Credits page.** A "Helping streak" card at the top: streak, best run, helping days, a 12-week grid
   (green = helped, outline = today), bonus rules. The streak chip and card already link here.
3. **Home.** Drop the repeats: the "Open near you" tile (the Nearby now section shows the count), and
   the four quick actions (Ask is the centre tab and in the sidebar, Map = Nearby, AI is in the top bar,
   Tours is in the sidebar and Profile). Order: greeting, streak, Credits and Helped, the ring (owner's
   choice), My way + In progress, Nearby now.
4. **Profile.** "Me" becomes "Profile" (tab, sidebar, page, AI page names). The URL stays `/me`, because
   the AI assistant's server guard allows that path. Profile keeps who you are, stats, Proof of Help
   and a "More" list (Credits, Tours, Spare minutes, Opportunities, History), plus a gear to Settings.
5. **Settings** (`/settings`, new page): Your information (name, skills, about), Appearance, Circles,
   About and impact, Sign out, Delete account. In the sidebar, and from Profile on phones.
6. **Sidebar.** 208 px (laptop 220 px), 36 px rows, 13 px text, grouped like the macOS Finder:
   Home, Nearby, My way · Explore: Tours, Spare minutes, Opportunities · You: Credits, History,
   Profile · then Settings and About above Haatmilao AI.
7. Build, test, deploy, commit, push. Update STATUS, ROADMAP, DESIGN_GUIDE, decisions log.
