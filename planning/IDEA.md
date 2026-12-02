# Idea: Sathi, help that's already nearby

Chosen on 3 Dec 2026 (Idea 1 of 3). Working name: **Sathi** (Bangla for "companion").
One app, entered in both competitions: JARVIS 5.0 (Track 3: Peer Skill-Swap & Micro-Help Hub) and ICRPSET 2026 Project Showcasing (Software).

## One-line pitch

A peer help network for any campus or community. Every request has a need, a place and a time. Sathi matches it to people who are nearby _or already heading there_, and help is paid in time credits, never money.

## Problem

- A student who is stuck (an assignment, a missing charger, notes, a project partner) can't find help in time, even though someone who could help is often walking past the same building.
- Help outside campus is scattered across Facebook groups and Messenger chats, with no trust and no way to match by place and time: sharing a ride home, a local guide on a trip, people for a game or study circle, a quick logo for a small shop, a job referral, urgent blood.
- Paid help locks out students who can't pay. Rides and meetups with strangers feel unsafe, especially for women.

## Solution

One matching engine for every kind of help:

- **Circles:** any campus, office, neighbourhood or tour group creates a circle, and people join with a code. No campus is hard-coded.
- **On-the-way matching (the innovation):** a request is pinned to a place. Sathi suggests helpers who are near it now, or who will be there soon according to their schedule or the destination they've entered.
- **Time credits:** 1 credit = 15 minutes of help. New users start with 3. Credits are earned by helping and spent to get help, so help stays free and fair.
- **AI request writer (Gemini, Groq fallback):** you type or speak a messy request in Bangla or English. The AI returns the category, skill tags, urgency, a credit estimate and a safety flag. For study requests it also gives a hint while you wait.

## Categories (same engine, different label)

| Category        | Example                                           | Extra                                                           |
| --------------- | ------------------------------------------------- | --------------------------------------------------------------- |
| Study           | "Stuck on recursion, need 15 minutes"             | AI hint while waiting                                           |
| Campus / Place  | "Need a charger at the library"                   | Live spot status                                                |
| Ride            | "Going to Mirpur at 5 PM, 2 seats"                | Fare split, women-only option, trip share, SOS                  |
| Tour            | "First time in Sylhet, need a local guide"        | Local guides and tour buddies, place tips, emergency info       |
| Adda / Meetup   | "Football at 6, need 4 more"                      | Interest groups with a seat limit                               |
| Work & Business | "Need a logo for my small shop"                   | Micro-tasks and mentoring. Any payment happens outside the app. |
| Jobs            | "Our office is hiring interns, can refer 2"       | Referrals and openings matched to skills                        |
| Urgent / Health | "Need O− blood at Dhaka Medical College Hospital" | Donors matched by blood group and distance                      |
| Lost & Found    | "Found a blue ID card at the bus stop"            | Pinned on the map                                               |

## Features

1. **AI request writer:** text or voice input (the browser's free speech recognition) turned into a clean request card.
2. **Sathi Radar:** a map and list of nearby requests, plus a "heading there" mode.
3. **Time-credit wallet:** a ledger of every credit earned and spent.
4. **Trust & safety:**
   - a verified badge for institutional or work emails
   - ratings after each help
   - report and block
   - a women-only filter
   - a "Safe Meet" checklist
5. **SOS and live trip share:**
   - a trip link sent through the phone's share sheet
   - a call button for 999
   - no paid SMS
6. **Live spot status:** quiet / busy / full reports that fade over time.
7. **Chat on each request:** Supabase Realtime.
8. **Impact dashboard:**
   - hours of help given
   - money saved
   - CO₂ avoided by shared rides
   - urgent requests answered
9. **Badges and streaks:** a leaderboard for each circle.
10. **Works for everyone:**
    - installable PWA that works offline
    - Bangla/English, dark mode, large text
    - works on phone, tablet, laptop and desktop

## Core demo flow (the ONE flow to polish)

1. A user types or speaks a request.
2. The AI fills in the request card.
3. The request is posted and appears on the Radar.
4. A nearby or on-the-way helper gets matched and accepts.
5. The two chat.
6. The help is marked done.
7. Credits move between them, and both rate each other.
8. The impact dashboard updates.

## SDGs

3 Good Health (blood/urgent help) · 4 Quality Education (peer study help) · 5 Gender Equality (women-only rides, SOS) · 8 Decent Work (micro-tasks, jobs, referrals) · 10 Reduced Inequalities (credits instead of money) · 11 Sustainable Cities (shared rides, local help) · 13 Climate Action (CO₂ saved by pooling)

## Build priority (until 8 Dec)

1. **Must have:**
   - circles and sign-in
   - AI request writer, post, Radar map
   - accept → chat → done → credits → rating
2. **Should have:**
   - rides with SOS and trip share
   - live spot status
   - urgent/blood requests
3. **Nice to have:**
   - tours, meetups, jobs/business
   - impact dashboard and badges
   - Bangla, PWA install
4. **Roadmap slide only:** push notifications, iOS App Store build

## For ICRPSET (technical depth and numbers)

- An evaluation script for the AI request writer:
  - category accuracy and tag relevance on a small labelled test set (Bangla and English)
  - average response time
  - how often the Groq fallback is used
- A small user test (3–5 people) with task completion time.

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
