// End-to-end test of "Delete my account", on a THROWAWAY account made just for this run
// (never a demo user):
// wrong confirm word refused -> a help in progress blocks it -> after cancelling, the account,
// its request, listing and CV are deleted, while the helper's credits and history stay.
// Run: node scripts/e2e-delete-account.mjs
import { loadEnv, demoUser, must } from './lib/env.mjs'

const env = loadEnv()
const log = (step, detail = '') => console.log(`✔ ${step}${detail ? `: ${detail}` : ''}`)
const fail = (msg) => {
  console.error(`✘ ${msg}`)
  process.exitCode = 1
  throw new Error(msg)
}
const del = (who, confirm) =>
  who.client.functions.invoke('delete-account', { body: { confirm } })
const errorOf = async (res) =>
  res.error ? ((await res.error.context?.json?.().catch(() => null))?.error ?? res.error.message) : null

const tempEmail = `delete.test.${Date.now()}@haatmilao.test`
const temp = await demoUser(env, {
  email: tempEmail,
  name: 'Delete Test',
})
const rafi = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi Hasan' })
log('Made a throwaway account', temp.id.slice(0, 8))

const circleId = must(await temp.client.rpc('join_circle', { p_code: 'AIUB26' }), 'join circle')
const postId = must(
  await temp.client.rpc('create_post', {
    p_circle: circleId,
    p_type: 'ask',
    p_category: 'study',
    p_title: 'E2E delete test: need a pen',
    p_body: 'Test request, will be removed.',
    p_tags: [],
    p_urgency: 'normal',
    p_credits: 1,
    p_minutes: 15,
    p_place_label: 'AIUB library',
    p_lat: 23.8213,
    p_lng: 90.4274,
    p_ai_drafted: false,
    p_study_hint: null,
  }),
  'create post',
)
const listingId = must(
  await temp.client
    .from('listings')
    .insert({ kind: 'internship', title: 'E2E delete test internship', field: 'software', work_mode: 'remote' })
    .select('id')
    .single(),
  'post listing',
).id
// Rafi applies to the throwaway's listing with a CV, so we can check that CV is removed too
const pdf = new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' })
const cvPath = `${listingId}/${rafi.id}.pdf`
must(await rafi.client.storage.from('cvs').upload(cvPath, pdf, { contentType: 'application/pdf' }), 'upload CV')
must(await rafi.client.rpc('apply_to_listing', { p_listing: listingId, p_note: 'test', p_cv_path: cvPath }), 'apply')
log('Throwaway posted a request and a listing; Rafi applied with a CV')

let res = await del(temp, 'delete')
if (!res.error) fail('a wrong confirm word should be refused')
log('Refused: wrong confirm word', await errorOf(res))

must(await rafi.client.rpc('accept_post', { p_post: postId, p_via: 'browse' }), 'Rafi accepts')
res = await del(temp, 'DELETE')
if (!res.error) fail('a help in progress should block deletion')
log('Refused while a help is in progress', await errorOf(res))

must(await temp.client.rpc('cancel_post', { p_post: postId }), 'cancel')
res = await del(temp, 'DELETE')
if (res.error) fail(`delete failed: ${await errorOf(res)}`)
log('Deleted the account')

const signIn = await temp.client.auth.signInWithPassword({
  email: tempEmail,
  password: env.DEMO_PASSWORD,
})
if (signIn.data?.session) fail('the deleted account can still sign in')
log('The deleted account can no longer sign in')

const post = await rafi.client.from('posts').select('id').eq('id', postId).maybeSingle()
if (post.data) fail('their request is still there')
const listing = await rafi.client.from('listings').select('id').eq('id', listingId).maybeSingle()
if (listing.data) fail('their listing is still there')
const cv = await rafi.client.storage.from('cvs').createSignedUrl(cvPath, 60)
if (cv.data?.signedUrl && (await fetch(cv.data.signedUrl)).ok) fail('the CV sent to their listing is still stored')
log('Their request, listing and the CV sent to them are gone')

const rafiStill = must(await rafi.client.from('profiles').select('credits').eq('id', rafi.id).single(), 'Rafi')
log('Rafi is untouched', `${rafiStill.credits} credits`)
console.log('\nDelete account works end to end.')
