# Haatmilao: every help starts with a handshake

**Haatmilao** (Bangla হাত মেলাও, "shake hands") is a location-based peer help network that **rides along your day**.
It turns the trips people already make and the minutes they already waste waiting into help for others: carrying things in relay chains, answering live questions, walking home together, teaching, guiding. Every help is confirmed with a **QR handshake**, and paid in **time credits, never money**.

One app, entered in both competitions: JARVIS 5.0 (Track 3: Peer Skill-Swap & Micro-Help Hub, with Track 1 Campus Flow & Commute built in) and ICRPSET 2026 Project Showcasing (Software).

**Name check (3 Dec 2026):**

- "Haatmilao" had zero web results, and `haatmilao.com` and `haatmilao.app` were not registered.
- Names dropped because they were taken or too common: Sathi, Pashe, Bhorsa, Jonaki (a registered trademark), Alongly (an existing app), Shohay (a pregnancy app with over 1M installs), Haterkache, Hatbodol (domains registered; the word usually means second-hand trading), Kindora, Handova, Palmpass.

## Everyday problems it solves

- You forgot your charger, notes or lab coat at home or in the hostel, and there's no time to go back.
- Your mother wants to send lunch or medicine across the city. A courier costs money and takes hours.
- A small home business (baker, tailor, book seller) can't afford delivery for every small order.
- You waste 10–30 minutes a day at bus stops, in queues and between classes.
- You don't know if the canteen is open, the road is flooded, the ATM has cash, or what a fair CNG fare is from here.
- Walking or riding home alone late feels unsafe, especially for women.
- You're stuck on an assignment while someone who could help is walking past the same building.
- Help for rides, tours, games, small jobs, referrals and urgent blood is scattered across Facebook groups, with no trust and no matching by place or time.
- Paid help shuts out students who can't pay.

## What makes it unique

We checked what already exists before deciding what to build (search on 3 Dec 2026):

| Idea                                                         | Already exists?                                                                       | Haatmilao                          |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------- | ---------------------------------- |
| Ask for help from people nearby                              | Yes (Maja, Mayo, HelpNear)                                                            | Kept as the base, not the headline |
| Ask questions to people at a place                           | Yes (Localmind, Bushlark, Rify, Anybody)                                              | Kept inside Spare Minutes          |
| Ride-sharing, skill-swap, blood-donor apps                   | Yes, each as a separate app                                                           | Combined in one engine             |
| **Relay chain: items handed from commuter to commuter**      | **No consumer app found**; only research papers and a cycling experiment in The Hague | **Headline innovation**            |
| **Matching your spare waiting minutes to nearby micro-help** | **No consumer app found**; only patents and personal to-do apps                       | **Innovation**                     |
| **Route Twins: people with the same daily path, every day**  | Not found as a help or safety feature                                                 | **Innovation**                     |
| **QR handshake as proof that help really happened**          | Not found in help apps                                                                | **Innovation (and the name)**      |

So it is not "one more help app". Its new idea is **help that uses trips and minutes people already have**.

## The five innovations

### 1. Relay Chain (headline)

Things travel across a campus or city by being handed from person to person, each one already going part of the way, like Mumbai's dabbawalas, but made of ordinary people.

- **Example:** "My charger is at Kuril, I'm at Mirpur." The app finds Rafi (Kuril → Banani, 3 PM) and Mitu (Banani → Mirpur, 3:40 PM) and plans a 2-hop chain.
- **Planner:**
  - It uses people's declared routes and time windows (Route Twins data) to build a time-aware graph.
  - A shortest-path search (A\* / Dijkstra over time windows) finds the chain with the fewest hops and the earliest arrival.
  - It is our own code, easy to explain in Q&A and a strong technical point for ICRPSET.
- **Every handover** is a QR handshake (with an optional photo), so the chain of custody is recorded.
- **Live tracking:** the item's position moves along the chain on the map.
- **Credits** are split between all the carriers. If a hop fails, the app re-plans from where the item is.
- **Rules:**
  - small, legal, sealed items only
  - the AI safety check blocks banned items (cash, weapons, drugs, documents of others)
  - credits are held in escrow until delivery

### 2. Spare Minutes

"I have 15 minutes at the bus stop." You tap one button, and the app offers tiny tasks that fit **exactly this place and this much time**:

- answer a live question about the spot: "Is the canteen open?", "Is the road flooded?", "Fair CNG fare from here?", "Does the ATM have cash?", "Is the library full?"
- explain a concept to someone nearby (5–15 minutes)
- carry one hop of a Relay Chain
- check or photograph something for someone ("Is the notice up on the board?")

Dead waiting time turns into help, credits and a **live city pulse**. Answers fade over time, so the map always shows the current state.

### 3. Route Twins

The app learns your regular paths, either from your schedule or the routes you save (never tracked in the background without permission). It then finds people who travel **the same path at the same time, every day**:

- walk home together at night as safety buddies
- set up standing carpools for rides (fare split, women-only option)
- form study pairs on the same bus
- find tour buddies on the same trip
- standing relay carriers for regular items (lunch from home every day)

### 4. QR Handshake (proof of presence)

Every in-person help ends with a handshake. One person shows a QR code and the other scans it, so it only works when both are physically together. This:

- confirms the help or the handover really happened, so credits can't be faked
- records the chain of custody in relays
- builds the trust score and **Proof of Help**
- gives the app its name: every help starts with a Haatmilao

### 5. On-the-way matching

Most help apps only look at who is nearby **now**. Haatmilao also looks at **where people are going**:

- you set a destination or import a schedule, and the app draws your route as a corridor
- requests along your way are shown, so you help without a detour
- the match score combines distance, on-the-way fit, skills, trust, rating and availability
- each match comes with a plain reason: "Rafi passes this spot in 8 minutes and knows Data Structures"

## The base help network (kept from before)

### Location core (map)

- Live map of requests, offers, relays, places and people (OpenStreetMap + Leaflet, free).
- **Privacy by default:** your location is blurred to about 200 m until a match is accepted, and only your matched partner sees the exact point. Ghost mode hides you completely.
- **Geofenced circles:** a circle has a boundary (campus, office, area), and the app suggests joining when you enter it.
- **Place pages:** any place (library, café, bus stop, tourist spot) has a page with:
  - live status: quiet / busy / full, plus answers from Spare Minutes
  - tips
  - open requests there
- **Needs heatmap:** shows where help is needed most.
- **Safe meeting points:** well-lit public spots suggested for meetups and handovers.
- **Nearby essentials:** hospitals, pharmacies, police and ATMs from OpenStreetMap, free.

### Help engine

- **Post types:**
  - **Ask:** "I need …"
  - **Offer:** "I'm going to New Market, I can pick something up"
  - **Swap:** "I teach Figma, you teach guitar"
  - **Group:** "Need 4 for football at 6"
  - **Relay:** "Send this from A to B"
- Lifecycle: open → matched → in progress → done, or cancelled or expired. Every state change is in real time.
- **Credit escrow:** credits are held when help is accepted and released at the QR handshake. Disputes go to the circle admin.
- **Time-credit wallet:** 1 credit = 15 minutes of help. New users start with 3, and a full ledger records every credit earned and spent.
- **Chat on each request,** with photo sharing and image compression.

### Categories (one engine, different label)

| Category           | Example                                            | What's special                                                             |
| ------------------ | -------------------------------------------------- | -------------------------------------------------------------------------- |
| Study & Skill-Swap | "Stuck on recursion, need 15 minutes"              | AI hint while waiting; two-way skill swaps; Spare Minutes tutoring         |
| Campus & Places    | "Need a charger at the library"                    | Live place status                                                          |
| Relay & Errands    | "Bring my lab coat from Hall 2"                    | Multi-hop Relay Chain, QR custody                                          |
| Ride & Commute     | "Going to Mirpur at 5 PM, 2 seats"                 | Route Twins, fare split, women-only, trip share, arrival check-in, SOS     |
| Tour & Travel      | "First time in Sylhet, need a local guide"         | Local guides and tour buddies, live questions to locals, nearby essentials |
| Adda & Meetups     | "Football at 6, need 4 more"                       | Seat limit, time/place poll, group chat                                    |
| Work & Business    | "Need a logo for my small shop"                    | Micro-tasks, mentoring slots, relay delivery for small sellers             |
| Jobs & Internships | "Our office is hiring interns, can refer 2"        | Referrals matched to skills and Proof of Help                              |
| Urgent & Blood     | "Need O− blood at Dhaka Medical College Hospital"  | Donors matched by blood group and distance; donation cooldown tracked      |
| Share & Borrow     | "Need a scientific calculator for 1 hour"          | Item lending with a return reminder                                        |
| Lost & Found       | "Found a blue ID card at the bus stop"             | Pinned on the map; AI matches lost and found posts                         |
| Relief & Volunteer | "Flood in our area, need dry food for 20 families" | Disaster mode for a circle, volunteer sign-up                              |

### AI (Gemini free tier, Groq fallback, through one Supabase Edge Function)

- **Request writer:** type or speak in Bangla, English or Banglish. The AI returns the category, tags, urgency, a credit estimate and a safety flag, and spots relay requests ("from A to B").
- **Photo to request (Gemini vision):** snap a math problem, a broken bike chain or a lost item, and the AI drafts the request.
- **Study hint while waiting:** a short hint, not the full answer.
- **Match and relay explanation:** one plain sentence on why this person or chain is a good fit.
- **Safety check:** flags scams, harassment, unsafe meetups and banned relay items.
- **Chat translation:** Bangla ↔ English.
- **Trip planner:** a one-day plan for a place, with local guides suggested.
- **Lost & Found matcher:** compares descriptions and photos of lost and found posts.
- **Staying in the free tier:** results are cached, each user has a rate limit, and the app still works without AI (manual form).

### Trust & safety

- **Verified badge** for institution or work emails, for example `@student.aiub.edu`. Free, through Supabase email verification.
- **Trust score** from QR handshakes, completed helps, ratings and reports.
- **Women-only** filter for rides, Route Twins, tours and meetups.
- **Safe Walk:**
  - share your route with a Route Twin or a trusted contact
  - if you leave the route or stop for too long, the app asks "Are you OK?"
  - if there's no answer, it prompts a share to your trusted contacts
- **Trip share and arrival check-in:** a live trip link through the phone's share sheet, and "Reached safely?" at the expected arrival time.
- **SOS:** one tap to call 999 and share your location with trusted contacts.
- **Safe Meet checklist** and suggested safe meeting points.
- Report, block, and a moderation queue for circle admins.

### Circles & community

- Anyone can create a circle for a campus, office, neighbourhood, club, mess or tour group, and people join by code or QR.
- **Circle admin panel:**
  - members, rules and announcements
  - reports, the needs heatmap and the circle's impact
- **Disaster mode:** an admin switches the circle to relief. The map then shows only needs and offers of shelter, food, rescue and blood, and relays carry relief items.

### Proof of Help & growth

- **Proof of Help profile:** a shareable, verified record (from QR handshakes) of help given and skills used, for a CV or job application.
- **Volunteer-hours certificate:** a PDF made in the browser, free.
- Badges, streaks and a leaderboard for each circle.

### Impact dashboard (SDG counters, live)

- Help hours given, money saved, **extra trips avoided by relays** and the CO₂ that saves, Spare Minutes turned into help, blood requests answered, relief requests met.
- Split by circle and by SDG.

### Platform & accessibility

- **Installable PWA** for Android, iPhone (from Safari), tablets, laptops and desktops.
- **Desktop layout:** the map with a side panel. On phones: bottom navigation, designed at 375–414px.
- **Offline:** you can post while offline, and it sends when you reconnect.
- **Low-data mode** for slow mobile connections.
- **Accessibility:** Bangla/English, dark mode, large text, screen-reader labels.

## Core demo flow (the ONE flow to polish)

1. "I left my charger at the hostel." The user types or speaks it, and the AI turns it into a relay request.
2. The app plans a 2-hop chain from Route Twins data and shows why each carrier fits.
3. The carriers accept, and the credits go into escrow.
4. At the pickup, the two do a QR handshake. The item moves on the map.
5. The second handover is another QR handshake.
6. The item is delivered with a final handshake.
7. The credits are split between the carriers, and everyone rates each other.
8. The impact dashboard updates: one trip avoided, CO₂ saved, Proof of Help.

Backup flow: Ask → on-the-way helper matched → chat → QR handshake → credits.

## SDGs

| SDG                        | How Haatmilao serves it                                                        |
| -------------------------- | ------------------------------------------------------------------------------ |
| 3 Good Health              | Blood donor matching, medicine relays, nearby hospitals and pharmacies, SOS    |
| 4 Quality Education        | Peer study help, skill swaps, Spare Minutes tutoring, AI hints that teach      |
| 5 Gender Equality          | Women-only rides and Route Twins, Safe Walk, arrival check-in                  |
| 8 Decent Work              | Micro-tasks, relay delivery for small businesses, job referrals, Proof of Help |
| 10 Reduced Inequalities    | Time credits instead of money, so anyone can get help                          |
| 11 Sustainable Communities | Shared rides, local help, live city pulse, disaster relief mode                |
| 12 Responsible Consumption | Share & Borrow instead of buying; relays instead of extra courier trips        |
| 13 Climate Action          | Relays use trips people already make, and pooling saves CO₂                    |
| 17 Partnerships            | Circles connect campuses, offices and communities                              |

## Build priority (until 8 Dec)

The idea is large. The judges score what **works**, so it's built in tiers, and each tier ends in a working app.

1. **Tier 1, the demo core (by 5 Dec):**
   - sign-in, circles
   - map with blurred location
   - Ask/Offer posts with the AI request writer, on-the-way matching
   - accept → chat → QR handshake → credits (escrow) → rating
2. **Tier 2, the headline innovations (by 6 Dec):**
   - saved routes (Route Twins data)
   - Relay Chain planner up to 3 hops, with QR handovers and live tracking
   - Spare Minutes with live place questions
   - impact dashboard, Proof of Help
3. **Tier 3 (by 7 Dec):**
   - Route Twins matching with Safe Walk, rides, Urgent & Blood
   - photo to request
   - Tour, Adda, Work/Jobs, Share & Borrow, Lost & Found
   - badges, Bangla, PWA install, desktop layout
4. **Roadmap slide (shown, not built):**
   - disaster mode
   - chat translation, trip planner
   - push notifications
   - volunteer certificate, iOS App Store build

## For ICRPSET (technical depth and numbers)

- **AI request writer:**
  - category accuracy and tag relevance on a labelled test set of about 50 requests in Bangla, English and Banglish
  - average response time
  - how often the Groq fallback is used
- **Relay planner:** on seeded routes, measure:
  - delivery success rate and average number of hops
  - delivery time compared with a direct trip
  - extra kilometres avoided
- **Matching:** whether the best on-the-way helper ranks in the top 3.
- **Small user test (3–5 people):** task completion time and a usability score.

## Free stack, and what we don't need

- **Used:**
  - Supabase Free (Auth, Postgres + RLS, Realtime, Storage, Edge Functions)
  - Gemini free tier with a Groq fallback
  - Vercel Hobby
  - OpenStreetMap + Leaflet: free maps, no key
  - Browser Geolocation, Web Speech, Web Share and camera (for QR scanning) APIs
  - our own relay planner code
- **Not used (each costs money or needs a card):**
  - Google Maps API
  - SMS/OTP services
  - payment gateways
  - Play Store or Apple developer accounts
  - a paid domain (`haatmilao.com` is free to register later, but it isn't needed: `*.vercel.app` is free)
  - a paid server

## Research sources (uniqueness check, 3 Dec 2026)

- Existing nearby-help apps: [Maja](https://apps.apple.com/app/id1475363069), [HelpNear](https://apps.apple.com/us/app/-/id6736410432)
- Existing place-question apps: [Localmind (TechCrunch)](https://techcrunch.com/2012/02/15/with-localmind-2-0-its-about-expert-local-answers-not-just-immediate-ones), [Bushlark](https://forums.androidcentral.com/threads/bushlark-real-time-local-q-a-shout-out-for-beta-users.596264), [Anybody](https://apps.apple.com/app/anybody/id6763201231)
- Multi-hop relay exists only in research: [PPtaxi (arXiv)](https://arxiv.org/pdf/1809.04733), [Crowdsourcing incentives for multi-hop parcel delivery (IEEE Access)](https://doaj.org/article/cfb76c9edf8c4210bce834166a789b95), [Crowd-shipping study (HEC Montréal)](https://chairelogistique.hec.ca/wp-content/uploads/2023/10/CrowdShipping.pdf)
- Idle-time micro-tasks exist only as patents: [US 11093871](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11093871)
