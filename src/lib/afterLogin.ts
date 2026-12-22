// Remember where a signed-out person was going (only event invite links), so after signing in
// (and joining a circle, for new people) they land on the invite instead of Home.
export const AFTER_LOGIN = 'hm-after-login'

/** Keep the path if it is an event invite link. */
export function rememberPath(path: string) {
  if (/^\/(events|tours)\/join\/[A-Za-z0-9]{8}(#k=[A-Za-z0-9_-]{22})?$/.test(path)) sessionStorage.setItem(AFTER_LOGIN, path)
}

/** Where to go after signing in: the saved invite, or Home. */
export function afterLoginPath() {
  const p = sessionStorage.getItem(AFTER_LOGIN)
  return p && /^\/(events|tours)\/join\/[A-Za-z0-9]{8}(#k=[A-Za-z0-9_-]{22})?$/.test(p) ? p : '/'
}
