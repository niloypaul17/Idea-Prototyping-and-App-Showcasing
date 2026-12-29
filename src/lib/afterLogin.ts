// Remember which shared link a signed-out person opened, so after signing in (and joining a community, for new people) they
// land there instead of on Home. Only addresses of lib/shared.ts are kept, an invite with its secret after the #.
import { sharedLink } from './shared.ts'

export const AFTER_LOGIN = 'hm-after-login'
const fine = (path: string) => {
  const [page, secret] = path.split(/(?=#)/)
  return Boolean(sharedLink(page)) && (!secret || /^#k=[A-Za-z0-9_-]{22}$/.test(secret))
}

export function rememberPath(path: string) {
  if (fine(path)) sessionStorage.setItem(AFTER_LOGIN, path)
}

/** Where to go after signing in: the link, or Home. */
export function afterLoginPath() {
  const p = sessionStorage.getItem(AFTER_LOGIN)
  return p && fine(p) ? p : '/'
}

/** They are there: the next sign-in leads to Home again. */
export function arrived(path: string) {
  if (sessionStorage.getItem(AFTER_LOGIN) === path) sessionStorage.removeItem(AFTER_LOGIN)
}
