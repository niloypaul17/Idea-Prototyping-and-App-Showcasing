// End-to-end test of Spare Minutes' quick place questions against the real project:
// Rafi asks -> Mitu answers -> Rafi can't answer his own -> Mitu can't answer twice ->
// a 6th open question is refused -> clean up.
// Run: node scripts/e2e-spare.mjs
import { loadEnv, demoUser, must } from './lib/env.mjs'

const env = loadEnv()
const log = (step, detail = '') => console.log(`✔ ${step}${detail ? `: ${detail}` : ''}`)
const fail = (msg) => {
  console.error(`✘ ${msg}`)
  process.exitCode = 1
  throw new Error(msg)
}
const refused = (res, what) => {
  if (!res.error) fail(`${what} should have been refused`)
  log(`Refused: ${what}`)
}

const rafi = await demoUser(env, { email: 'rafi.demo@haatmilao.test', name: 'Rafi Hasan' })
const mitu = await demoUser(env, { email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman' })
const circleId = must(await rafi.client.rpc('join_circle', { p_code: 'AIUB26' }), 'circle')
const ask = (text) =>
  rafi.client
    .from('place_questions')
    .insert({ circle_id: circleId, place_label: 'AIUB library', lat: 23.8213, lng: 90.4274, question: text })
    .select('id')
    .single()

const made = []
try {
  // start clean: remove Rafi's own earlier open questions so the cap test is exact
  await rafi.client.from('place_questions').delete().eq('asked_by', rafi.id)
  const q = must(await ask('E2E: Is the library full right now?'), 'ask')
  made.push(q.id)
  log('Rafi asked a quick question')

  must(await mitu.client.from('place_answers').insert({ question_id: q.id, answer: 'About half full, seats on the 2nd floor' }), 'answer')
  const answers = must(await rafi.client.from('place_answers').select('answer').eq('question_id', q.id), 'read')
  if (answers.length !== 1) fail('Rafi should see one answer')
  log('Mitu answered; Rafi sees it', answers[0].answer)

  refused(await rafi.client.from('place_answers').insert({ question_id: q.id, answer: 'me' }), 'answering your own question')
  refused(await mitu.client.from('place_answers').insert({ question_id: q.id, answer: 'again' }), 'answering twice')
  refused(
    await rafi.client.from('place_questions').insert({
      circle_id: circleId, place_label: 'Gate', lat: 23.82, lng: 90.42, question: 'Open for a week?',
      expires_at: new Date(Date.now() + 7 * 864e5).toISOString(),
    }),
    'a question that stays open for a week',
  )
  for (let i = 2; i <= 5; i++) made.push(must(await ask(`E2E: question number ${i}?`), `ask ${i}`).id)
  refused(await ask('E2E: the sixth question?'), 'a 6th open question')
  console.log('\nSpare Minutes questions work end to end.')
} finally {
  if (made.length) await rafi.client.from('place_questions').delete().in('id', made)
  console.log('  (test data removed)')
}
