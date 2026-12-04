// Seeds realistic demo data into the AIUB Campus circle: six demo people with skills,
// trips and open requests around AIUB, Kuril and Kuratoli.
// Safe to run more than once: it skips requests that already exist.
//
// Run: node scripts/seed-demo.mjs   (needs DEMO_PASSWORD in .env.local)
import { loadEnv, demoUser, must } from './lib/env.mjs'

const env = loadEnv()
const minutesFromNow = (m) => new Date(Date.now() + m * 60_000).toISOString()

const people = [
  { key: 'mitu', email: 'mitu.demo@haatmilao.test', name: 'Mitu Rahman', skills: ['english', 'presentation'], bio: 'BBA, 2nd year. Lives at Kuril.' },
  { key: 'rafi', email: 'rafi.demo@haatmilao.test', name: 'Rafi Hasan', skills: ['recursion', 'data structures', 'c++'], bio: 'CSE, 3rd year. Walks from Kuril every morning.' },
  { key: 'nusrat', email: 'nusrat.demo@haatmilao.test', name: 'Nusrat Jahan', skills: ['figma', 'ui design', 'illustrator'], bio: 'Designs posters for three campus clubs.' },
  { key: 'tanvir', email: 'tanvir.demo@haatmilao.test', name: 'Tanvir Ahmed', skills: ['driving', 'banani', 'networking'], bio: 'Drives to Banani after class most days.' },
  { key: 'sadia', email: 'sadia.demo@haatmilao.test', name: 'Sadia Islam', skills: ['first aid', 'blood donor o-'], bio: 'Red Crescent volunteer.' },
  { key: 'arif', email: 'arif.demo@haatmilao.test', name: 'Arif Chowdhury', skills: ['physics', 'calculus', 'guitar'], bio: 'Comes by bus from Bashundhara.' },
]

const posts = [
  {
    by: 'nusrat', type: 'ask', category: 'study', title: 'Need a second pair of eyes on my Figma prototype',
    body: 'Usability check for my HCI project before tomorrow. About 30 minutes, laptop ready.',
    tags: ['figma', 'ui design', 'hci'], urgency: 'normal', credits: 2, minutes: 30,
    place: 'AIUB D building, 3rd floor', lat: 23.82262, lng: 90.42690,
  },
  {
    by: 'tanvir', type: 'offer', category: 'ride', title: 'Driving to Banani 11 at 5 PM, 2 seats free',
    body: 'Leaving from Kuratoli gate. Happy to drop anyone on the way along the Airport Road.',
    tags: ['banani', 'ride'], urgency: 'low', credits: 1, minutes: 30,
    place: 'Kuratoli gate', lat: 23.82408, lng: 90.42990,
  },
  {
    by: 'sadia', type: 'ask', category: 'urgent', title: 'Need O− blood for a patient at Kurmitola Hospital',
    body: 'One bag needed by 7 PM today. Donor must be 18+ and not donated in the last 4 months.',
    tags: ['blood donor o-', 'blood'], urgency: 'high', credits: 3, minutes: 45,
    place: 'Kurmitola General Hospital', lat: 23.81830, lng: 90.40870,
  },
  {
    by: 'arif', type: 'ask', category: 'borrow', title: 'Need a scientific calculator for the 2 PM quiz',
    body: 'Casio fx-991 or similar. I will return it right after the quiz at 3 PM.',
    tags: ['calculator'], urgency: 'normal', credits: 1, minutes: 15,
    place: 'AIUB annex building', lat: 23.82171, lng: 90.42812,
  },
  {
    by: 'mitu', type: 'ask', category: 'relay', title: 'Bring my charger from Kuril to the AIUB library',
    body: 'Left my laptop charger at the hostel gate near Kuril bus stop. The guard has it in a blue pouch.',
    tags: ['errand', 'charger'], urgency: 'normal', credits: 2, minutes: 20,
    place: 'Kuril bus stop', lat: 23.82052, lng: 90.42150,
  },
  {
    by: 'rafi', type: 'offer', category: 'study', title: 'Can explain linked lists between classes',
    body: 'Free from 1 to 2 PM at the library. Bring your code or your notes.',
    tags: ['data structures', 'linked list', 'c++'], urgency: 'low', credits: 1, minutes: 15,
    place: 'AIUB library', lat: 23.82205, lng: 90.42752,
  },
]

const trips = {
  // Mitu and Rafi make the same walk every day around the same time, with Route Twins on: a demo pair
  rafi: { from_label: 'Kuril bus stop', from_lat: 23.8205, from_lng: 90.421, to_label: 'Kuratoli gate', to_lat: 23.824, to_lng: 90.43, mode: 'walk', leaves_in: 5, twins: true },
  mitu: { from_label: 'Kuril flyover stop', from_lat: 23.8209, from_lng: 90.4216, to_label: 'AIUB gate', to_lat: 23.8236, to_lng: 90.4295, mode: 'walk', leaves_in: 12, twins: true },
  arif: { from_label: 'Bashundhara gate', from_lat: 23.8155, from_lng: 90.4255, to_label: 'AIUB', to_lat: 23.8223, to_lng: 90.4273, mode: 'bus', leaves_in: 15 },
  nusrat: { from_label: 'AIUB', from_lat: 23.8223, from_lng: 90.4273, to_label: 'Kurmitola Hospital', to_lat: 23.8185, to_lng: 90.4092, mode: 'rickshaw', leaves_in: 30 },
}

const users = {}
for (const p of people) {
  const u = await demoUser(env, p)
  must(await u.client.rpc('join_circle', { p_code: 'AIUB26' }), `join ${p.key}`)
  must(await u.client.from('profiles').update({ full_name: p.name, skills: p.skills, bio: p.bio }).eq('id', u.id), `profile ${p.key}`)
  users[p.key] = u
  console.log(`✔ ${p.name}`)
}

const circleId = must(await users.mitu.client.from('circles').select('id').eq('code', 'AIUB26').single(), 'circle').id

for (const p of posts) {
  const u = users[p.by]
  const existing = must(
    await u.client.from('posts').select('id').eq('author_id', u.id).eq('title', p.title).in('status', ['open', 'matched']),
    'existing',
  )
  if (existing.length) {
    console.log(`· exists: ${p.title}`)
    continue
  }
  must(
    await u.client.rpc('create_post', {
      p_circle: circleId, p_type: p.type, p_category: p.category, p_title: p.title, p_body: p.body,
      p_tags: p.tags, p_urgency: p.urgency, p_credits: p.credits, p_minutes: p.minutes,
      p_place_label: p.place, p_lat: p.lat, p_lng: p.lng, p_ai_drafted: false,
    }),
    `post ${p.title}`,
  )
  console.log(`✔ posted: ${p.title}`)
}

for (const [key, t] of Object.entries(trips)) {
  const u = users[key]
  const { leaves_in, ...trip } = t
  must(await u.client.from('trips').update({ active: false }).eq('user_id', u.id).eq('active', true), 'old trips')
  must(await u.client.from('trips').insert({ ...trip, leaves_at: minutesFromNow(leaves_in), repeat_daily: true }), `trip ${key}`)
  console.log(`✔ trip: ${people.find((p) => p.key === key).name}, ${t.from_label} → ${t.to_label}`)
}

// Main admins (demo accounts until the team's real emails replace them in app_admins), and a circle
// admin for AIUB Campus so the circle admin screen can be shown: Nusrat.
const adminPeople = [
  { email: 'arnob.admin@haatmilao.test', name: 'Arnob Sarker Supta' },
  { email: 'niloy.admin@haatmilao.test', name: 'Niloy Paul' },
]
const admins = []
for (const a of adminPeople) {
  const u = await demoUser(env, a)
  must(await u.client.rpc('join_circle', { p_code: 'AIUB26' }), `join ${a.email}`)
  must(await u.client.from('profiles').update({ full_name: a.name }).eq('id', u.id), `profile ${a.email}`)
  admins.push(u)
  console.log(`✔ main admin: ${a.name}`)
}
must(
  await admins[0].client.rpc('set_member_role', {
    p_circle: circleId,
    p_user: users.nusrat.id,
    p_role: 'admin',
  }),
  'Nusrat circle admin',
)
console.log('✔ circle admin: Nusrat Jahan (AIUB Campus)')

console.log('\nDemo data ready. Sign in as any demo person with DEMO_PASSWORD, e.g. mitu.demo@haatmilao.test')
