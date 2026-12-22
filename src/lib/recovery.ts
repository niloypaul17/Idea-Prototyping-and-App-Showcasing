// Recovery code: chat history on a new phone, without us being able to read it.
// The phone makes one more key pair, the "backup", and locks its private half with a random 24-character code.
// The server stores the locked half; the code is shown once and never leaves the phone. Members' phones lock
// every chat key for the backup too (it is registered like one more device), so the code opens all chats.
// Pure Web Crypto, no Supabase here (tested in tests/privateChat.test.ts).
const subtle = () => globalThis.crypto.subtle
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ' // no I, L, O or U: nobody mixes them up with 1 and 0

/** 24 random characters in groups of four: about 10^36 possibilities, so guessing is hopeless. */
export const newCode = () =>
  [...crypto.getRandomValues(new Uint8Array(24))].map((x) => LETTERS[x % 32]).join('').replace(/(.{4})(?=.)/g, '$1-')

/** What someone typed, tidied: small letters, spaces and look-alikes are fine. '' = not a code. */
export function cleanCode(typed: string): string {
  const s = typed.toUpperCase().replace(/[\s-]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0')
  return s.length === 24 && [...s].every((c) => LETTERS.includes(c)) ? s : ''
}

async function codeKey(code: string, salt: Uint8Array<ArrayBuffer>) {
  const raw = await subtle().importKey('raw', new TextEncoder().encode(cleanCode(code)), 'PBKDF2', false, ['deriveKey'])
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 200_000 }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

/** Make a backup key pair and lock its private half with the code. */
export async function makeBackup(code: string) {
  const pair = await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey'])
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, await codeKey(code, salt), await subtle().exportKey('pkcs8', pair.privateKey))
  const locked = new Uint8Array(12 + ct.byteLength)
  locked.set(iv)
  locked.set(new Uint8Array(ct), 12)
  return { publicKey: b64(new Uint8Array(await subtle().exportKey('raw', pair.publicKey))), salt: b64(salt), locked: b64(locked) }
}

/** The backup's private key, or null when the code is wrong. */
export async function openBackup(code: string, salt: string, locked: string): Promise<CryptoKey | null> {
  if (!cleanCode(code)) return null
  const bytes = unb64(locked)
  try {
    const pt = await subtle().decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, await codeKey(code, unb64(salt)), bytes.subarray(12))
    return await subtle().importKey('pkcs8', pt, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey'])
  } catch {
    return null
  }
}
