import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  lockSecretWithKey,
  lockWithSecret,
  newInviteSecret,
  secretFromHash,
  unlockSecretWithKey,
  unlockWithSecret,
} from '../src/lib/inviteKey.ts'

const makeKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
const raw = async (k: CryptoKey) => Buffer.from(await crypto.subtle.exportKey('raw', k)).toString('hex')

test('a joiner with the link secret gets the same tour key back', async () => {
  const tourKey = await makeKey()
  const secret = newInviteSecret()
  assert.match(secret, /^[A-Za-z0-9_-]{22}$/)
  const back = await unlockWithSecret(secret, await lockWithSecret(secret, tourKey))
  assert.equal(await raw(back), await raw(tourKey))
})

test('a wrong secret cannot open the key', async () => {
  const locked = await lockWithSecret(newInviteSecret(), await makeKey())
  await assert.rejects(unlockWithSecret(newInviteSecret(), locked))
})

test('members can read the secret back with the tour key, others cannot', async () => {
  const k = await makeKey()
  const secret = newInviteSecret()
  assert.equal(await unlockSecretWithKey(k, await lockSecretWithKey(secret, k)), secret)
  await assert.rejects(unlockSecretWithKey(await makeKey(), await lockSecretWithKey(secret, k)))
})

test('reads the secret from the link hash only when it is well formed', () => {
  const s = newInviteSecret()
  assert.equal(secretFromHash(`#k=${s}`), s)
  assert.equal(secretFromHash('#k=short'), '')
  assert.equal(secretFromHash(''), '')
})
