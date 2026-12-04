// Haatmilao is in testing (owner, 4 Dec): registration is closed. The database enforces it
// (migration 20261207090000_registration_closed.sql); this flag only changes what the app shows:
// a testing notice on the welcome and sign-in pages, and a clear message when someone tries to sign up.
// All buttons stay (owner: "don't hide buttons and features").
// To open registration later: set this to false AND drop the registration_guard trigger.
export const TESTING = true

// The notice shows once per visit to each page in a tab (sessionStorage), not on every step back and forth.
const SEEN_KEY = 'haatmilao.testing-notice'
export function noticeSeen(page: string): boolean {
  try {
    return sessionStorage.getItem(`${SEEN_KEY}.${page}`) === '1'
  } catch {
    return false
  }
}
export function markNoticeSeen(page: string) {
  try {
    sessionStorage.setItem(`${SEEN_KEY}.${page}`, '1')
  } catch {
    /* private mode: the notice may show again, which is fine */
  }
}
