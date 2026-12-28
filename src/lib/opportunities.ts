// Opportunities: jobs, internships, tuition and rooms to let. Types, labels and the list filter.
// (Tables, rules and the private CV bucket: supabase/migrations/20261204110000_opportunities.sql)

import { moneyLocale, t } from './i18n.ts'
export type ListingKind = 'job' | 'internship' | 'tuition' | 'to_let'
export type Field =
  'software' | 'design' | 'marketing' | 'teaching' | 'finance' | 'research' | 'admin' | 'other'
export type WorkMode = 'onsite' | 'remote' | 'hybrid'
export type ForWhom = 'anyone' | 'female' | 'male' | 'family' | 'students'

// tuition only (migration 20270112130000). The pay is in `rent`, the wished tutor in `for_whom`, the place in `work_mode`.
export type Side = 'wanted' | 'teach'
export type Level = 'play' | '1-5' | '6-8' | 'ssc' | 'hsc' | 'admission' | 'university' | 'other'
export type Medium = 'bangla' | 'english_version' | 'english' | 'madrasa' | 'any'

export type Listing = {
  id: string
  circle_id: string | null // the community it is posted under (null = everyone)
  kind: ListingKind
  title: string
  org: string
  area: string
  field: Field | null
  work_mode: WorkMode | null
  paid: boolean
  pay_label: string
  rent: number | null
  for_whom: ForWhom | null
  details: string
  apply_by: string | null
  is_demo: boolean
  featured: boolean
  poster_id: string | null
  active: boolean
  /** to-let only: the poster ticked "let people call me" (the number itself is fetched with listing_phone) */
  show_phone?: boolean
  created_at: string
  /** to-let only: paths in the public "listing-photos" bucket */
  photos?: string[]
  side?: Side | null
  level?: Level | null
  subjects?: string[]
  medium?: Medium | null
  days?: number | null
}

export type Application = {
  id: string
  listing_id: string
  applicant_id: string
  note: string
  cv_path: string | null
  status: 'sent' | 'seen' | 'shortlisted' | 'declined'
  created_at: string
}

export const KINDS: { id: ListingKind; label: string }[] = [
  { id: 'job', label: 'Jobs' },
  { id: 'internship', label: 'Internships' },
  { id: 'tuition', label: 'Tuition' },
  { id: 'to_let', label: 'To-let' },
]
/** ads that people answer with a private chat, without a CV */
export const byChat = (kind: ListingKind) => kind === 'to_let' || kind === 'tuition'
export const SIDES: Record<Side, string> = { wanted: 'Tutor wanted', teach: 'I can teach' }
export const LEVELS: Record<Level, string> = {
  play: 'Play to KG', '1-5': 'Class 1 to 5', '6-8': 'Class 6 to 8', ssc: 'Class 9 to 10 (SSC)', hsc: 'Class 11 to 12 (HSC)',
  admission: 'Admission test', university: 'University', other: 'Something else',
}
export const MEDIUMS: Record<Medium, string> = { bangla: 'Bangla medium', english_version: 'English version', english: 'English medium', madrasa: 'Madrasa', any: 'Any medium' }
export const SUBJECTS = ['All subjects', 'Bangla', 'English', 'Maths', 'Physics', 'Chemistry', 'Biology', 'ICT', 'Accounting', 'Arabic', 'Drawing', 'Programming']
export const TEACH_WHERE: Record<WorkMode, string> = { onsite: 'At home', remote: 'Online', hybrid: 'At home or online' }
export const FIELDS: Record<Field, string> = {
  software: 'Software',
  design: 'Design',
  marketing: 'Marketing',
  teaching: 'Teaching',
  finance: 'Finance',
  research: 'Research',
  admin: 'Admin',
  other: 'Other',
}
export const WORK_MODES: Record<WorkMode, string> = {
  onsite: 'On-site',
  remote: 'Remote',
  hybrid: 'Hybrid',
}
export const FOR_WHOM: Record<ForWhom, string> = {
  anyone: 'Anyone',
  female: 'Women',
  male: 'Men',
  family: 'Family',
  students: 'Students',
}
export const STATUS_LABEL: Record<Application['status'], string> = {
  sent: 'Sent',
  seen: 'Seen',
  shortlisted: 'Shortlisted',
  declined: 'Not this time',
}

export const MAX_CV_BYTES = 2 * 1024 * 1024 // matches the bucket limit

// ---------- to-let photos (public bucket "listing-photos", rules in 20261211091000_cv_and_photos.sql) ----------
export const MAX_PHOTOS = 6

/** Where photo number `index` (0-5) of an ad is stored: <ad id>/<index>-<6-12 letters or digits>.jpg,
 *  the only shape the database accepts. */
export function photoPath(listingId: string, index: number, random: string) {
  if (!Number.isInteger(index) || index < 0 || index >= MAX_PHOTOS) throw new Error('An ad has at most 6 photos')
  const tail = (random.toLowerCase().replace(/[^a-z0-9]/g, '') + 'x0x0x0').slice(0, 12)
  return `${listingId}/${index}-${tail}.jpg`
}

/** How many more photos fit: the ad has `have`, the person picked `picked`. */
export function photoSlots(have: number, picked: number) {
  return Math.max(0, Math.min(picked, MAX_PHOTOS - have))
}

export type Filters = {
  kind: ListingKind
  query?: string
  field?: Field
  workMode?: WorkMode
  paidOnly?: boolean
  maxRent?: number
  forWhom?: ForWhom
  side?: Side
  level?: Level
  minPay?: number // tuition
}

// Keep the listings that match every filter that is set. "Anyone" rooms match every "for whom".
export function filterListings(list: Listing[], f: Filters): Listing[] {
  const q = f.query?.trim().toLowerCase() ?? ''
  return list.filter(
    (l) =>
      l.kind === f.kind &&
      (!q || `${l.title} ${l.org} ${l.area} ${(l.subjects ?? []).flatMap((s) => [s, t(s)]).join(' ')}`.toLowerCase().includes(q)) &&
      (!f.field || l.field === f.field) &&
      (!f.workMode || l.work_mode === f.workMode || (l.kind === 'tuition' && l.work_mode === 'hybrid')) &&
      (!f.side || l.side === f.side) &&
      (!f.level || l.level === f.level) &&
      (f.minPay == null || (l.rent ?? 0) >= f.minPay) &&
      (!f.paidOnly || l.paid) &&
      (f.maxRent == null || (l.rent ?? Infinity) <= f.maxRent) &&
      (!f.forWhom || l.for_whom === f.forWhom || l.for_whom === 'anyone'),
  )
}

// "৳6,500 / month" for rooms and tuition, the pay label (or Unpaid) for work
export function priceLine(l: Listing) {
  if (byChat(l.kind)) return l.rent != null ? `৳${l.rent.toLocaleString(moneyLocale())} / ${t('month')}` : ''
  return l.pay_label || (l.paid ? 'Paid' : 'Unpaid')
}

/** Where a listing's page lives: rooms are under To-let, the rest under Jobs. */
export const listingPath = (l: { id: string; kind: ListingKind }) =>
  `${l.kind === 'to_let' ? '/to-let' : '/opportunities'}/${l.id}`

/** the small facts of an ad, in the language of the app */
export const factsOf = (l: Listing): string[] =>
  (l.kind === 'tuition'
    ? [
        l.side && t(SIDES[l.side]), l.level && t(LEVELS[l.level]), ...(l.subjects ?? []).map((s) => t(s)), l.medium && t(MEDIUMS[l.medium]),
        l.days && (l.days === 1 ? t('1 day a week') : t('{n} days a week', { n: l.days })), l.work_mode && t(TEACH_WHERE[l.work_mode]),
        l.side === 'wanted' && l.for_whom && l.for_whom !== 'anyone' && t(l.for_whom === 'female' ? 'Prefers a woman as tutor' : 'Prefers a man as tutor'),
      ]
    : [l.kind === 'to_let' && l.for_whom && t(`For ${FOR_WHOM[l.for_whom].toLowerCase()}`), l.work_mode && t(WORK_MODES[l.work_mode]), l.field && t(FIELDS[l.field])]
  ).filter((x) => typeof x === 'string' && x !== '') as string[]
