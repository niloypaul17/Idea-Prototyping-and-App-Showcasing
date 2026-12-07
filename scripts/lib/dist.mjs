// Serve the BUILT app (dist/) to a Playwright browser context without a server: requests for
// http://app.local/ are answered from the dist folder (single-page app: unknown paths get index.html).
// Used by scripts that check a build before it is deployed. The database is the real one.
import { existsSync, readFileSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'

export const DIST_BASE = 'https://app.local' // https: encryption (crypto.subtle) needs a secure page
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain',
}

export async function serveDist(context) {
  const dist = join(process.cwd(), 'dist')
  await context.route(`${DIST_BASE}/**`, (route) => {
    const p = normalize(decodeURIComponent(new URL(route.request().url()).pathname)).replace(/^[\/]+/, '')
    let file = join(dist, p)
    if (!file.startsWith(dist) || !existsSync(file) || !extname(file)) file = join(dist, 'index.html')
    route.fulfill({ status: 200, body: readFileSync(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' })
  })
}
