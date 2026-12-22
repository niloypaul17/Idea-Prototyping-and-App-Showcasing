// Tour chat storage format. Since 22 Dec the chat is NOT end-to-end encrypted (owner's choice: like a
// normal group chat, no keys, no waiting, a new member reads the whole history at once).
// Who can read it is decided by the database (row level security: tour members only) plus HTTPS.
// The server, and anyone with database access, CAN read messages. Haatmilao says so in the app and Privacy page.
//
//   message   "p1:" + JSON { t: text, n?: file name, r/rq/rw?: reply, call?: 'audio' | 'video' }
//   file      the file's own bytes in the private `tour-files` bucket
//   old       "e2e1:..." messages and files from before: locked for good, shown as "Older locked message"
//
// `TourLock` keeps the shape the chat screens already use, so they did not need rewriting.

/** What a chat message holds. t: text, n: file name, r/rq/rw: the message replied to (id, short quote, author),
 *  call: this message starts a call. */
export type ChatPayload = { t: string; poll?: { o: string[] }; vote?: { p: string; i: number }; n?: string; r?: string; rq?: string; rw?: string; call?: 'audio' | 'video' }

/** Version number of the plain format. Wallpaper files are named `.w100`; old locked ones are `.w1`, `.w2`... */
export const PLAIN_VERSION = 100

export type TourLock = {
  version: number
  encrypt: (payload: ChatPayload) => Promise<string>
  decrypt: (body: string) => Promise<ChatPayload | null>
  encryptFile: (file: Blob) => Promise<Blob>
  decryptFile: (data: Blob, body: string) => Promise<Blob | null>
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined)

/** An old end-to-end locked message or file: nobody can open it any more. */
export const isOldLocked = (body: string) => body.startsWith('e2e1:')

export const plainLock: TourLock = {
  version: PLAIN_VERSION,
  async encrypt(payload) {
    return `p1:${JSON.stringify(payload)}`
  },
  async decrypt(body) {
    if (!body.startsWith('p1:')) return null
    try {
      const o = JSON.parse(body.slice(3))
      if (typeof o?.t !== 'string') return null
      return {
        t: o.t,
        n: str(o.n, 120),
        r: str(o.r, 40),
        rq: str(o.rq, 120),
        rw: str(o.rw, 60),
        call: o.call === 'audio' || o.call === 'video' ? o.call : undefined,
      }
    } catch {
      return null
    }
  },
  // the bucket only takes octet-stream; callers set the real type again when they open the file
  async encryptFile(file) {
    return new Blob([file], { type: 'application/octet-stream' })
  },
  async decryptFile(data, body) {
    return isOldLocked(body) ? null : data
  },
}
