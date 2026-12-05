// Which websites a browser may call our Edge Functions from (security report, finding 3, owner OK 6 Dec).
// Only the live app and local development. Any other site gets the app's own address back, so the browser
// refuses to hand it the answer. (Calls still need the person's sign-in token; this is an extra layer.)
// Scripts outside a browser (our e2e tests) send no Origin and are not affected: CORS is a browser rule.
export const APP_ORIGIN = 'https://haatmilao.vercel.app'
const ALLOWED = [APP_ORIGIN, 'http://localhost:5173', 'http://localhost:4173']

export const allowOrigin = (origin: string | null) =>
  origin && ALLOWED.includes(origin) ? origin : APP_ORIGIN

// Wraps a function's handler: whatever it answers, the Allow-Origin header is set for this request.
export function withCors(handler: (req: Request) => Promise<Response> | Response) {
  return async (req: Request) => {
    const res = await handler(req)
    const headers = new Headers(res.headers)
    headers.set('Access-Control-Allow-Origin', allowOrigin(req.headers.get('origin')))
    headers.append('Vary', 'Origin')
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers })
  }
}
