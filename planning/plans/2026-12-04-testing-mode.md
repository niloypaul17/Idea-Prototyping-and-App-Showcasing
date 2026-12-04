# Testing mode: registration closed, testing notice, terms and privacy

Owner (4 Dec): "this is still in test, make sure no more users can register, a popup will show in welcome and
sign in or sign up that this is still in testing and you can not register, make sure I will not get sued,
make sure everything is free."

**Goal:** nobody new can create an account (enforced by the database, not only hidden in the app); the welcome
and sign-in pages say so in a popup; a plain Terms and privacy page sets expectations. All free.

## Tasks

1. **Close registration in the database** (`supabase/migrations/20261207090000_registration_closed.sql`).
   - `signup_allowlist(email)` (RLS on, no policies: not readable through the API), seeded with the demo emails.
   - Trigger `registration_guard` BEFORE INSERT on `auth.users`: refuses any email not on the list
     ("Registration is closed while Haatmilao is in testing"); an invite works once (row removed on use).
   - `allow_signup(email)`: main admins only, lets one email register (test scripts, a judge if needed).
   - Test first: `tests/sql/registration.test.sql` (stranger refused, member can't invite, admin invite works once).
   - `scripts/lib/env.mjs` `demoUser`: before signing up a new test account, a main admin allows its email.
2. **App: testing notice** (`src/lib/testing.ts` `TESTING = true`; `src/components/TestingNotice.tsx`, the shared
   glass `Sheet`): shown on the welcome page and on sign in (once per visit to each page in a tab).
   Sign up switch, "Create an account" and the welcome page's Sign up button are hidden; `?mode=signup` opens sign in.
   Apple / Google buttons hidden while testing (they would create accounts, and they used other companies' logos
   on buttons that did nothing).
3. **Terms and privacy page** (`/terms`, public): prototype for a competition, no warranty, credits are not money,
   safety and emergency number, what is stored and where, who sees what, delete account, open-source credits.
   Linked from the notice, the sign-in page and About.
4. Verify: SQL test, live sign-up refused, e2e scripts still pass, screenshots at 375/414 light and dark; docs.
