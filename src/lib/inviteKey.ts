// Invite secret: lets a new member read a tour's chat history the moment they join (owner, 15 Dec).
// A member's phone makes a random secret, locks every chat key it holds with that secret and stores the
// locked copies; the secret itself is stored locked with the tour key, so only members can read it back.
// The secret travels only in the invite link after the "#", which browsers never send to any server.
// Whoever opens the link and joins can unlock the keys. When a member leaves, the app deletes the
// locked copies (migration 20261224100000) so the person who left can't use the old link for new keys.
// Pure Web Crypto, no Supabase here, so it can be tested with `npm test`.
const subtle = () => globalThis.crypto.subtle
function b64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const urlSafe = (s: string) => s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unUrlSafe = (s: string) => s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)

export const newInviteSecret = () => urlSafe(b64(crypto.getRandomValues(new Uint8Array(16))))

const aesKey = (secret: string, usage: KeyUsage[]) =>
  subtle().importKey('raw', unb64(unUrlSafe(secret)), 'AES-GCM', false, usage)

/** Lock a tour key (AES-GCM 256) with the invite secret: "iv+locked" as base64. */
export async function lockWithSecret(secret: string, tourKey: CryptoKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const locked = await subtle().wrapKey('raw', tourKey, await aesKey(secret, ['wrapKey']), { name: 'AES-GCM', iv })
  const out = new Uint8Array(12 + locked.byteLength)
  out.set(iv)
  out.set(new Uint8Array(locked), 12)
  return b64(out)
}

export async function unlockWithSecret(secret: string, wrapped: string) {
  const bytes = unb64(wrapped)
  return subtle().unwrapKey(
    'raw',
    bytes.subarray(12),
    await aesKey(secret, ['unwrapKey']),
    { name: 'AES-GCM', iv: bytes.subarray(0, 12) },
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  )
}

/** Lock the secret itself with a tour key, so members (who hold that key) can show the link again. */
export async function lockSecretWithKey(secret: string, tourKey: CryptoKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, tourKey, new TextEncoder().encode(secret))
  const out = new Uint8Array(12 + ct.byteLength)
  out.set(iv)
  out.set(new Uint8Array(ct), 12)
  return b64(out)
}

export async function unlockSecretWithKey(tourKey: CryptoKey, locked: string) {
  const bytes = unb64(locked)
  const pt = await subtle().decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, tourKey, bytes.subarray(12))
  return new TextDecoder().decode(pt)
}

/** The secret in an invite link's "#k=..." part (empty when there is none). */
export const secretFromHash = (hash: string) => /^#k=([A-Za-z0-9_-]{22})$/.exec(hash)?.[1] ?? ''
