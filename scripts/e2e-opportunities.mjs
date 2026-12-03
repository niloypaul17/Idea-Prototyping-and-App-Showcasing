// End-to-end test of Opportunities against the real Supabase project:
// demo listings exist -> apply to a demo job (no CV kept) -> can't apply twice ->
// a member posts a real internship -> another member uploads a PDF CV and applies ->
// a stranger can't open the CV, the poster can -> poster shortlists -> clean up.
// Run: node scripts/e2e-opportunities.mjs
import { loadEnv, demoUser, must } from './lib/env.mjs'

const env = loadEnv()
const log = (step, detail = '') => console.log(`✔ ${step}${detail ? `: ${detail}` : ''}`)
const fail = (msg) => {
  console.error(`✘ ${msg}`)
  process.exitCode = 1
  throw new Error(msg)
}
const expectError = (res, what) => {
  if (!res.error) fail(`${what} should have been refused`)
  log(`Refused: ${what}`, res.error.message)
}

const mitu = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman' })
const rafi = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi Hasan' })
const arif = await demoUser(env, { email: 'arif.demo@haatmilao.test', name: 'Arif Chowdhury' })

// a tiny valid PDF
const pdf = new Blob([
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF',
], { type: 'application/pdf' })

let listingId = null
let cvPath = null
let demoApp = null
try {
  const demo = must(await mitu.client.from('listings').select('id, kind, title').eq('is_demo', true), 'listings')
  log('Demo listings', `${demo.length} (${['job', 'internship', 'to_let'].map((k) => `${demo.filter((d) => d.kind === k).length} ${k}`).join(', ')})`)
  if (demo.length < 18) fail('expected 18 demo listings')

  const job = demo.find((d) => d.kind === 'job')
  demoApp = must(await mitu.client.rpc('apply_to_listing', { p_listing: job.id, p_note: 'E2E test', p_cv_path: 'x/y.pdf' }), 'apply demo')
  const row = must(await mitu.client.from('applications').select('cv_path').eq('id', demoApp).single(), 'read app')
  if (row.cv_path !== null) fail('demo application kept a CV path')
  log('Applied to a demo job', 'no CV kept')
  expectError(await mitu.client.rpc('apply_to_listing', { p_listing: job.id, p_note: 'again' }), 'applying twice')

  listingId = must(
    await rafi.client
      .from('listings')
      .insert({ kind: 'internship', title: 'E2E test internship', org: 'Test lab', area: 'Kuril', field: 'software', work_mode: 'remote', pay_label: 'Unpaid', paid: false })
      .select('id')
      .single(),
    'post listing',
  ).id
  log('Rafi posted a real internship')
  expectError(await rafi.client.from('listings').insert({ kind: 'job', title: 'Fake demo', is_demo: true }), 'posting a listing marked demo')
  expectError(await mitu.client.rpc('apply_to_listing', { p_listing: listingId, p_note: 'no cv' }), 'applying without a CV')

  cvPath = `${listingId}/${mitu.id}.pdf`
  must(await mitu.client.storage.from('cvs').upload(cvPath, pdf, { contentType: 'application/pdf' }), 'upload CV')
  expectError(await mitu.client.storage.from('cvs').upload(`${listingId}/${arif.id}.pdf`, pdf, { contentType: 'application/pdf' }), 'uploading under someone else’s name')
  const appId = must(await mitu.client.rpc('apply_to_listing', { p_listing: listingId, p_note: 'E2E test note', p_cv_path: cvPath }), 'apply real')
  log('Mitu uploaded a PDF CV and applied')

  const stranger = await arif.client.storage.from('cvs').createSignedUrl(cvPath, 60)
  if (stranger.data?.signedUrl) fail('a stranger could open the CV')
  log('Refused: a stranger opening the CV')
  const poster = must(await rafi.client.storage.from('cvs').createSignedUrl(cvPath, 60), 'poster CV link')
  const res = await fetch(poster.signedUrl)
  if (!res.ok || !(await res.text()).startsWith('%PDF')) fail('poster could not download the CV')
  log('Poster opened the CV')

  expectError(await mitu.client.rpc('set_application_status', { p_application: appId, p_status: 'shortlisted' }), 'applicant changing the status')
  must(await rafi.client.rpc('set_application_status', { p_application: appId, p_status: 'shortlisted' }), 'shortlist')
  const seen = must(await mitu.client.from('applications').select('status').eq('id', appId).single(), 'status')
  if (seen.status !== 'shortlisted') fail('status not shortlisted')
  log('Rafi shortlisted Mitu; Mitu sees it')
  console.log('\nOpportunities work end to end.')
} finally {
  if (cvPath) await mitu.client.storage.from('cvs').remove([cvPath])
  if (listingId) await rafi.client.from('listings').delete().eq('id', listingId)
  if (demoApp) await mitu.client.from('applications').delete().eq('id', demoApp)
  console.log('  (test data removed)')
}
