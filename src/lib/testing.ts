// Haatmilao is in testing (owner, 15 Dec): new registrations are closed. The database enforces it
// (migration 20261225090000_registration_closed_again.sql, trigger registration_guard on auth.users: only an
// email a main admin let in with allow_signup() can register, once). This flag only changes what the app
// shows: a notice on the welcome and sign-in pages and a clear message when someone tries to sign up.
// Every button and feature stays (owner: don't hide anything). Existing accounts sign in as before.
// To open registration later: set TESTING to false AND run `drop trigger registration_guard on auth.users;`.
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
