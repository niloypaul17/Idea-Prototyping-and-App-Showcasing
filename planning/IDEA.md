# Pashe: someone's always beside you

**Pashe** (Bangla পাশে, "beside you") is a location-based peer help network for any campus, office, neighbourhood or trip.
Every request has a need, a place and a time. Pashe matches it to people who are **near that place now, or already heading there**, and help is paid in **time credits, never money**.

Name chosen on 3 Dec 2026. A web and App Store search found no app with this name. The similar Bangla name "Haterkache" is already taken, so it was avoided.
One app, entered in both competitions: JARVIS 5.0 (Track 3: Peer Skill-Swap & Micro-Help Hub) and ICRPSET 2026 Project Showcasing (Software).

## Problem

- **Help is close but invisible.** Someone stuck on an assignment, missing a charger or looking for a project partner can't find help in time, even though someone who could help is walking past the same building.
- **Help is scattered.** Rides home, local guides on a trip, players for a game, a logo for a small shop, a job referral, urgent blood: all of it lives in Facebook groups and Messenger chats, with no matching by place or time and no trust.
- **Help costs money or feels unsafe.** Paid help shuts out students who can't pay. Meeting strangers for rides, tours or meetups feels risky, especially for women.
- **In a crisis, the map is missing.** During floods or emergencies, needs (shelter, food, blood, rescue) and offers aren't on one live map.

## Solution in one line

One location-aware matching engine for every kind of everyday help, with a trust layer and a time-credit economy, and AI that turns a messy sentence or photo into a matched request.

## The innovation: on-the-way matching

Most help apps only look at who is nearby right now. Pashe also looks at **where people are going**:

- You set a destination ("going to the library at 2", "heading to Mirpur 10") or import your class or work schedule.
- Pashe draws your route as a corridor and shows requests **along your way**, so you help without a detour.
- The match score combines distance, on-the-way fit, skills, trust, rating and availability. The app explains each match: "Rafi passes this spot in 8 minutes and knows Data Structures."

## Modules and features

### 1. Location core (Pashe Map)

- Live map of requests, offers, places and people (OpenStreetMap + Leaflet, free).
- **Privacy by default:** your location is blurred to about 200 m until a match is accepted, and only your matched partner sees the exact point. Ghost mode hides you completely.
- **On-the-way mode:** destination or schedule → route corridor → requests along the way, with walking ETA.
- **Geofenced circles:** a circle has a boundary (campus, office, area). Pashe suggests joining when you enter it.
- **Place pages:** any place (library, café, bus stop, tourist spot) has a page with:
  - live status: quiet / busy / full, reported by people and fading over time
  - tips
  - open requests there
- **Needs heatmap:** shows where help is needed most. Circle admins can use it to plan.
- **Safe meeting points:** well-lit public spots suggested for meetups.
- **Nearby essentials:** hospitals, pharmacies, police and ATMs from OpenStreetMap, free.

### 2. Help engine

- **Four post types:**
  - **Ask:** "I need …"
  - **Offer:** "I'm going to New Market, I can pick something up"
  - **Swap:** "I teach Figma, you teach guitar"
  - **Group:** "Need 4 for football at 6"
- Lifecycle: open → matched → in progress → done, or cancelled or expired. Every state change is in real time.
- **Credit escrow:** credits are held when help is accepted and released when both confirm it's done. Disputes go to the circle admin.
- **Time-credit wallet:** 1 credit = 15 minutes of help. New users start with 3, and a full ledger records every credit earned and spent.
- **Chat on each request,** with photo sharing and image compression.

### 3. Categories (one engine, different label)

| Category           | Example                                            | What's special                                                               |
| ------------------ | -------------------------------------------------- | ---------------------------------------------------------------------------- |
| Study & Skill-Swap | "Stuck on recursion, need 15 minutes"              | AI hint while waiting; two-way skill swaps                                   |
| Campus & Places    | "Need a charger at the library"                    | Live place status                                                            |
| Ride & Commute     | "Going to Mirpur at 5 PM, 2 seats"                 | Fare split, women-only, trip share, arrival check-in, SOS                    |
| Tour & Travel      | "First time in Sylhet, need a local guide"         | Local guides and tour buddies, AI trip plan, nearby essentials, group budget |
| Adda & Meetups     | "Football at 6, need 4 more"                       | Seat limit, time/place poll, group chat                                      |
| Work & Business    | "Need a logo for my small shop"                    | Micro-tasks, mentoring slots, small-business help board                      |
| Jobs & Internships | "Our office is hiring interns, can refer 2"        | Referrals matched to skills and Proof of Help                                |
| Urgent & Blood     | "Need O− blood at Dhaka Medical College Hospital"  | Donors matched by blood group and distance; donation cooldown tracked        |
| Errands & Pick-up  | "Can anyone bring my lab coat from Hall 2?"        | Best fit for on-the-way matching                                             |
| Share & Borrow     | "Need a scientific calculator for 1 hour"          | Item lending with a return reminder                                          |
| Lost & Found       | "Found a blue ID card at the bus stop"             | Pinned on the map; AI matches lost and found posts                           |
| Relief & Volunteer | "Flood in our area, need dry food for 20 families" | Disaster mode for a circle, volunteer sign-up                                |

### 4. AI (Gemini free tier, Groq fallback, through one Supabase Edge Function)

- **Request writer:** type or speak in Bangla, English or Banglish. The AI returns the category, tags, urgency, a credit estimate and a safety flag.
- **Photo to request (Gemini vision):** snap a math problem, a broken bike chain or a lost item, and the AI drafts the request.
- **Study hint while waiting:** a short hint, not the full answer, so peer learning still happens.
- **Match explanation:** one plain sentence on why this person is a good match.
- **Safety check:** flags scams, harassment and unsafe meeting requests before they're posted.
- **Chat translation:** Bangla ↔ English.
- **Trip planner:** a one-day plan for a place, with local Pashe guides suggested.
- **Lost & Found matcher:** compares descriptions and photos of lost and found posts.
- **Staying in the free tier:** results are cached, each user has a rate limit, and the app still works without AI (manual form).

### 5. Trust & safety

- **Verified badge** for institution or work emails, for example `@student.aiub.edu`. Free, through Supabase email verification.
- **Trust score** from verified status, completed helps, ratings and reports.
- **Women-only** filter for rides, tours and meetups.
- **Safe Meet checklist** before every in-person meetup, and safe meeting points suggested.
- **Trip share and arrival check-in:**
  - a live trip link goes out through the phone's share sheet
  - "Reached safely?" asks at the expected arrival time
  - if there's no answer, trusted contacts get a share prompt
- **SOS:** one tap to call 999 and share your location with trusted contacts.
- Report, block, and a moderation queue for circle admins.

### 6. Circles & community

- Anyone can create a circle for a campus, office, neighbourhood, club, mess or tour group, and people join by code or QR.
- **Circle admin panel:**
  - members, rules and announcements
  - reports, the needs heatmap and the circle's impact
- **Disaster mode:** an admin switches the circle to relief. The map then shows only needs and offers of shelter, food, rescue and blood.

### 7. Proof of Help & growth

- **Proof of Help profile:** a shareable, verified record of help given and skills used. Students can add it to a CV or job application (SDG 8).
- **Volunteer-hours certificate:** a PDF made in the browser, free.
- Badges, streaks and a leaderboard for each circle.

### 8. Impact dashboard (SDG counters, live)

- Help hours given, money saved by not paying for help, CO₂ avoided by shared rides, blood requests answered, relief requests met.
- Split by circle and by SDG.

### 9. Platform & accessibility

- **Installable PWA** for Android, iPhone (from Safari), tablets, laptops and desktops.
- **Desktop layout:** the map with a side panel. On phones: bottom navigation, designed at 375–414px.
- **Offline:** you can post while offline, and it sends when you reconnect.
- **Low-data mode** for slow mobile connections.
- **Accessibility:** Bangla/English, dark mode, large text, screen-reader labels.

## Core demo flow (the ONE flow to polish)

1. A user speaks a request or snaps a photo.
2. The AI fills in the request card.
3. The request is posted and appears on the map.
4. A helper who is on the way gets matched, with the reason shown.
5. The helper accepts and the credits are held.
6. The two chat.
7. Both confirm the help is done.
8. The credits are released and both rate each other.
9. The impact dashboard and Proof of Help update live.

## SDGs

| SDG                        | How Pashe serves it                                                    |
| -------------------------- | ---------------------------------------------------------------------- |
| 3 Good Health              | Blood donor matching, nearby hospitals and pharmacies, SOS             |
| 4 Quality Education        | Peer study help, skill swaps, AI hints that teach instead of answering |
| 5 Gender Equality          | Women-only rides and meetups, trip share, arrival check-in             |
| 8 Decent Work              | Micro-tasks, small-business help, job referrals, Proof of Help         |
| 10 Reduced Inequalities    | Time credits instead of money, so anyone can get help                  |
| 11 Sustainable Communities | Shared rides, local help, disaster relief mode                         |
| 13 Climate Action          | CO₂ saved by pooling, relief coordination during floods                |
| 17 Partnerships            | Circles connect campuses, offices and communities                      |

## Build priority (until 8 Dec)

The idea is large. The judges score what **works**, so it's built in tiers, and each tier ends in a working app.

1. **Tier 1, the demo core (by 5 Dec):**
   - sign-in, circles
   - map with blurred location, Ask/Offer posts, AI request writer
   - on-the-way matching
   - accept → chat → done → credits (escrow) → rating
2. **Tier 2 (by 6 Dec):**
   - Ride & Commute with trip share, arrival check-in and SOS
   - Urgent & Blood
   - live place status
   - impact dashboard, Proof of Help
3. **Tier 3 (by 7 Dec):**
   - photo to request
   - Tour, Adda, Work/Jobs, Share & Borrow, Lost & Found
   - badges, Bangla, PWA install, desktop layout
4. **Roadmap slide (shown, not built):**
   - disaster mode
   - chat translation, trip planner
   - push notifications
   - volunteer certificate, iOS App Store build

## For ICRPSET (technical depth and numbers)

- **Evaluation script for the AI request writer:**
  - category accuracy and tag relevance on a labelled test set of about 50 requests in Bangla, English and Banglish
  - average response time
  - how often the Groq fallback is used
- **Matching test:** on seeded data, check whether the best on-the-way helper ranks in the top 3.
- **Small user test (3–5 people):** task completion time and a usability score.

## Free stack, and what we don't need

- **Used:**
  - Supabase Free (Auth, Postgres + RLS, Realtime, Storage, Edge Functions)
  - Gemini free tier with a Groq fallback
  - Vercel Hobby
  - OpenStreetMap + Leaflet: free maps, no key
  - Browser Geolocation, Web Speech and Web Share APIs
- **Not used (each costs money or needs a card):**
  - Google Maps API
  - SMS/OTP services
  - payment gateways
  - Play Store or Apple developer accounts
  - a paid domain
  - a paid server
