// End-to-end encryption for tour chats, with the browser's own Web Crypto (no library, free).
// The server stores only locked data (migration 20261212090000_tour_e2ee.sql explains the tables).
//
//   device key   ECDH P-256, made once per phone/browser and account. The private half is kept in
//                this browser's IndexedDB and can't be exported; the public half goes to device_keys.
//   tour key     AES-GCM 256 per tour and version. Locked ("wrapped") for each member's device with
//                a key both sides can work out (ECDH) and nobody else can.
//   message      "e2e1:<version>:<iv>:<locked JSON>"   JSON = { t: text, n?: file name }
//   file         the file bytes locked with the same tour key: <iv (12 bytes)><locked bytes>
import { supabase } from './supabase'
import { readPayload } from './tourChat'
import type { GameKind } from './chatGames'
import type { ReactionKind } from './feed'
import { cleanCode, makeBackup, newCode, openBackup } from './recovery'
import { lockSecretWithKey, lockWithSecret, newInviteSecret, unlockSecretWithKey, unlockWithSecret } from './inviteKey'

/** Where the join page leaves the invite secret for this tour until the chat has used it (this tab only). */
export const inviteStoreKey = (tourId: string) => `hm-invite-${tourId}`

const enc = new TextEncoder()
const dec = new TextDecoder()
const subtle = () => globalThis.crypto.subtle

export const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

// ---------- this device's key pair (IndexedDB) ----------
type Device = { id: string; keys: CryptoKeyPair; publicKey: string }

function idb<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('hm-e2ee', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('keys')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const tx = open.result.transaction('keys', mode)
      const req = run(tx.objectStore('keys'))
      req.onsuccess = () => resolve(req.result as T)
      req.onerror = () => reject(req.error)
      tx.oncomplete = () => open.result.close()
    }
  })
}

const devices = new Map<string, Promise<Device>>()

/** This device's key for this account: made the first time, then registered (public half only). */
export function myDevice(userId: string): Promise<Device> {
  if (!devices.has(userId)) {
    devices.set(
      userId,
      (async () => {
        let d = await idb<Device | undefined>('readonly', (s) => s.get(`device:${userId}`))
        if (!d) {
          const keys = await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey'])
          const publicKey = b64(await subtle().exportKey('raw', keys.publicKey))
          d = { id: crypto.randomUUID(), keys, publicKey }
          await idb('readwrite', (s) => s.put(d, `device:${userId}`))
        }
        const { error } = await supabase.rpc('register_device_key', { p_id: d.id, p_public_key: d.publicKey })
        if (error) throw error
        return d
      })().catch((e) => {
        devices.delete(userId)
        throw e
      }),
    )
  }
  return devices.get(userId)!
}

// the key two devices share: my private half + their public half
async function pairKey(mine: Pick<CryptoKeyPair, 'privateKey'>, theirPublic: string) {
  const pub = await subtle().importKey('raw', unb64(theirPublic), { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  return subtle().deriveKey({ name: 'ECDH', public: pub }, mine.privateKey, { name: 'AES-GCM', length: 256 }, false, [
    'wrapKey',
    'unwrapKey',
  ])
}

async function wrapFor(device: Device, theirPublic: string, tourKey: CryptoKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const locked = await subtle().wrapKey('raw', tourKey, await pairKey(device.keys, theirPublic), { name: 'AES-GCM', iv })
  const out = new Uint8Array(12 + locked.byteLength)
  out.set(iv)
  out.set(new Uint8Array(locked), 12)
  return b64(out)
}

async function unwrapFrom(mine: Pick<CryptoKeyPair, 'privateKey'>, senderPublic: string, wrapped: string) {
  const bytes = unb64(wrapped)
  return subtle().unwrapKey(
    'raw',
    bytes.subarray(12),
    await pairKey(mine, senderPublic),
    { name: 'AES-GCM', iv: bytes.subarray(0, 12) },
    { name: 'AES-GCM', length: 256 },
    true, // so this device can lock it for new members too
    ['encrypt', 'decrypt'],
  )
}

/** A short code to compare in person: the same code on both phones = nobody swapped the key. */
export async function safetyCode(publicKey: string) {
  const h = new Uint8Array(await subtle().digest('SHA-256', unb64(publicKey)))
  return Array.from(h.subarray(0, 6), (x) => String(x % 100).padStart(2, '0'))
    .join('')
    .replace(/(\d{4})(?=\d)/g, '$1 ')
}

// ---------- one tour ----------
/** What a locked chat message holds. Everything here is encrypted, so the server never sees a reply's
 *  quote or who it answers. t: text, n: file name, r/rq/rw: the message replied to (id, short quote,
 *  author), call: this message starts a call. */
export type ChatPayload = {
  t: string; n?: string; r?: string; rq?: string; rw?: string; call?: 'audio' | 'video'
  poll?: { o: string[] }
  game?: GameKind
  fw?: true // forwarded from another chat
  // hidden messages about another one (lib/tourChat.ts foldControls): a vote, a reaction ('' = taken back), an edit, a game move
  vote?: { p: string; i: number }
  re?: { m: string; k: ReactionKind | '' }
  ed?: { m: string; t: string }
  mv?: { m: string; c: number }
}

export type TourLock = {
  /** the version new messages use; null while waiting for a member to share the key */
  version: number | null
  encrypt: (payload: ChatPayload) => Promise<string>
  decrypt: (body: string) => Promise<ChatPayload | null>
  encryptFile: (file: Blob) => Promise<Blob>
  decryptFile: (data: Blob, body: string) => Promise<Blob | null>
  /** share keys with members' devices that lack them; make a new key when someone left */
  sync: () => Promise<void>
  /** the secret for the invite link (made the first time); '' while this phone has no key yet */
  inviteSecret: () => Promise<string>
}

export function isLocked(body: string) {
  return /^e2e1:\d+:/.test(body)
}

export async function openTour(tourId: string, userId: string): Promise<TourLock> {
  const device = await myDevice(userId)
  const keys = new Map<number, CryptoKey>()
  let current: number | null = null
  let loading: Promise<void> | null = null
  let stuckSince = 0 // when this phone first found it had no key for the current version

  async function loadMine() {
    const { data } = await supabase
      .from('tour_keys')
      .select('version, wrapped, sender_key')
      .eq('tour_id', tourId)
      .eq('device_id', device.id)
    for (const r of data ?? []) {
      if (keys.has(r.version) || !r.sender_key) continue
      try {
        keys.set(r.version, await unwrapFrom(device.keys, r.sender_key, r.wrapped))
      } catch {
        /* locked for an older key of this device: another member will share it again */
      }
    }
  }

  async function shareMissing() {
    const { data: missing } = await supabase.rpc('tour_key_missing', { p_tour: tourId })
    const rows: { version: number; device_id: string; wrapped: string }[] = []
    for (const m of (missing ?? []) as { version: number; device_id: string; public_key: string }[]) {
      const k = keys.get(m.version)
      if (k) rows.push({ version: m.version, device_id: m.device_id, wrapped: await wrapFor(device, m.public_key, k) })
    }
    if (rows.length) await supabase.rpc('share_tour_key', { p_tour: tourId, p_by: device.id, p_rows: rows })
  }

  async function sync() {
    await loadMine()
    const { data: tour } = await supabase.from('tours').select('key_version, key_rotate').eq('id', tourId).single()
    if (tour && (tour.key_version === 0 || tour.key_rotate)) {
      // first chat, or someone left: try to make the next key (only one member wins)
      const { data: won } = await supabase.rpc('claim_tour_key', { p_tour: tourId, p_device: device.id })
      if (typeof won === 'number') {
        const k = await subtle().generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
        keys.set(won, k)
        await supabase.rpc('share_tour_key', {
          p_tour: tourId,
          p_by: device.id,
          p_rows: [{ version: won, device_id: device.id, wrapped: await wrapFor(device, device.publicKey, k) }],
        })
        tour.key_version = won
      } else {
        const again = await supabase.from('tours').select('key_version').eq('id', tourId).single()
        if (again.data) tour.key_version = again.data.key_version
        await loadMine()
      }
    }
    current = tour && keys.has(tour.key_version) ? tour.key_version : null
    if (current === null && tour && tour.key_version > 0) {
      // No key for this phone and nobody has shared one yet. Give a member 3 s to share, then make a
      // fresh key ourselves (shared with every member's device below), so nobody waits for someone else.
      stuckSince ||= Date.now()
      if (Date.now() - stuckSince > 3000) {
        await supabase.rpc('request_tour_key_rotation', { p_tour: tourId })
        const { data: won } = await supabase.rpc('claim_tour_key', { p_tour: tourId, p_device: device.id })
        if (typeof won === 'number') {
          const k = await subtle().generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
          keys.set(won, k)
          await supabase.rpc('share_tour_key', {
            p_tour: tourId,
            p_by: device.id,
            p_rows: [{ version: won, device_id: device.id, wrapped: await wrapFor(device, device.publicKey, k) }],
          })
          current = won
          stuckSince = 0
        } else {
          await loadMine() // someone else won: their key is on its way to us
          const again = await supabase.from('tours').select('key_version').eq('id', tourId).single()
          current = again.data && keys.has(again.data.key_version) ? again.data.key_version : null
        }
      }
    } else stuckSince = 0
    await shareMissing()
  }

  /** Joined with a link that carried the invite secret: open the locked keys now, so history reads at once. */
  async function redeemInvite() {
    const secret = sessionStorage.getItem(inviteStoreKey(tourId)) ?? localStorage.getItem(inviteStoreKey(tourId)) // the second: kept while a private event had to approve me
    if (!secret) return
    const { data } = await supabase.from('tour_invite_keys').select('version, wrapped').eq('tour_id', tourId)
    const rows: { version: number; device_id: string; wrapped: string }[] = []
    for (const r of data ?? []) {
      try {
        const k = await unlockWithSecret(secret, r.wrapped)
        keys.set(r.version, k)
        rows.push({ version: r.version, device_id: device.id, wrapped: await wrapFor(device, device.publicKey, k) })
      } catch {
        /* a link from before someone left: those keys are gone, the normal key sharing takes over */
      }
    }
    if (rows.length) await supabase.rpc('share_tour_key', { p_tour: tourId, p_by: device.id, p_rows: rows })
    if (rows.length || !data?.length) [sessionStorage, localStorage].forEach((s) => s.removeItem(inviteStoreKey(tourId)))
  }

  async function inviteSecret(): Promise<string> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const { data: t } = await supabase.from('tours').select('invite_secret_enc, invite_secret_version').eq('id', tourId).single()
      let secret = ''
      let enc: string = t?.invite_secret_enc ?? ''
      if (enc && t?.invite_secret_version != null && keys.has(t.invite_secret_version)) {
        try {
          secret = await unlockSecretWithKey(keys.get(t.invite_secret_version)!, enc)
        } catch {
          return ''
        }
      } else if (enc) return '' // made by a key this phone does not hold yet
      else {
        if (current === null) return ''
        secret = newInviteSecret()
        enc = await lockSecretWithKey(secret, keys.get(current)!)
      }
      const rows: { version: number; wrapped: string }[] = []
      for (const [version, k] of keys) rows.push({ version, wrapped: await lockWithSecret(secret, k) })
      const { data: ok } = await supabase.rpc('set_tour_invite', {
        p_tour: tourId,
        p_version: t?.invite_secret_version ?? current,
        p_secret_enc: enc,
        p_rows: rows,
      })
      if (ok) return secret
    }
    return ''
  }

  await redeemInvite()
  await sync()

  const lock: TourLock = {
    inviteSecret,
    get version() {
      return current
    },
    sync,
    async encrypt(payload) {
      if (current === null) throw new Error('Waiting for a member to share the chat key. Try again in a moment.')
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, keys.get(current)!, enc.encode(JSON.stringify(payload)))
      return `e2e1:${current}:${b64(iv)}:${b64(ct)}`
    },
    async decrypt(body) {
      const m = /^e2e1:(\d+):([A-Za-z0-9+/=]+):([A-Za-z0-9+/=]+)$/.exec(body)
      if (!m) return null
      let k = keys.get(Number(m[1]))
      if (!k) {
        await (loading ??= loadMine().finally(() => (loading = null))) // many messages at once ask only once
        k = keys.get(Number(m[1]))
      }
      if (!k) return null
      try {
        const pt = await subtle().decrypt({ name: 'AES-GCM', iv: unb64(m[2]) }, k, unb64(m[3]))
        return readPayload(JSON.parse(dec.decode(pt)))
      } catch {
        return null
      }
    },
    async encryptFile(file) {
      if (current === null) throw new Error('Waiting for a member to share the chat key. Try again in a moment.')
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, keys.get(current)!, await file.arrayBuffer())
      return new Blob([iv, ct], { type: 'application/octet-stream' })
    },
    async decryptFile(data, body) {
      const v = Number(/^e2e1:(\d+):/.exec(body)?.[1])
      const k = keys.get(v)
      if (!k) return null
      try {
        const bytes = new Uint8Array(await data.arrayBuffer())
        return new Blob([await subtle().decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, k, bytes.subarray(12))])
      } catch {
        return null
      }
    },
  }
  return lock
}

// ---------- recovery code (lib/recovery.ts explains it) ----------
const allChats = async () => ((await supabase.rpc('my_chats')).data ?? []) as { id: string }[]

/** A new code for all my chats; an older one stops working. Show it once: nobody can look it up later. */
export async function newRecoveryCode(userId: string): Promise<string> {
  await myDevice(userId)
  const code = newCode()
  const b = await makeBackup(code)
  const { error } = await supabase.rpc('save_key_backup', { p_id: crypto.randomUUID(), p_public_key: b.publicKey, p_salt: b.salt, p_locked: b.locked })
  if (error) throw error
  // lock every key this phone holds for the backup now, not only when each chat is opened next
  for (const c of await allChats()) await openTour(c.id, userId).catch(() => {})
  return code
}

/** Is there a code, and does it open more than this phone can read? */
export async function recoveryState(userId: string): Promise<{ hasCode: boolean; missing: boolean }> {
  const { data: b } = await supabase.from('key_backups').select('device_id').maybeSingle()
  if (!b) return { hasCode: false, missing: false }
  const device = await myDevice(userId)
  const { data } = await supabase.from('tour_keys').select('tour_id, version, device_id').in('device_id', [b.device_id, device.id])
  const mine = new Set((data ?? []).filter((k) => k.device_id === device.id).map((k) => k.tour_id + k.version))
  return { hasCode: true, missing: (data ?? []).some((k) => k.device_id === b.device_id && !mine.has(k.tour_id + k.version)) }
}

/** Open all chats on this phone with the code. Returns how many keys it brought, or null when the code is wrong. */
export async function openWithCode(userId: string, typed: string): Promise<number | null> {
  const { data: b, error } = await supabase.from('key_backups').select('device_id, salt, locked').maybeSingle()
  if (error) throw error
  if (!b || !cleanCode(typed)) return null
  const privateKey = await openBackup(typed, b.salt, b.locked)
  if (!privateKey) return null
  const device = await myDevice(userId)
  const { data } = await supabase.from('tour_keys').select('tour_id, version, wrapped, sender_key').eq('device_id', b.device_id)
  const rows: Record<string, { version: number; device_id: string; wrapped: string }[]> = {}
  for (const r of data ?? []) {
    if (!r.sender_key) continue
    const key = await unwrapFrom({ privateKey }, r.sender_key, r.wrapped).catch(() => null)
    if (key) (rows[r.tour_id] ??= []).push({ version: r.version, device_id: device.id, wrapped: await wrapFor(device, device.publicKey, key) })
  }
  let n = 0
  for (const [tour, list] of Object.entries(rows)) n += Number((await supabase.rpc('share_tour_key', { p_tour: tour, p_by: device.id, p_rows: list })).data ?? 0)
  return n
}
