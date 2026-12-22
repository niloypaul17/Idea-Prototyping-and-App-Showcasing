// Opportunities: jobs, internships and rooms to let. Types, labels and the list filter.
// (Tables, rules and the private CV bucket: supabase/migrations/20261204110000_opportunities.sql)

import { moneyLocale, t } from './i18n.ts'
export type ListingKind = 'job' | 'internship' | 'to_let'
export type Field =
  'software' | 'design' | 'marketing' | 'teaching' | 'finance' | 'research' | 'admin' | 'other'
export type WorkMode = 'onsite' | 'remote' | 'hybrid'
export type ForWhom = 'anyone' | 'female' | 'male' | 'family' | 'students'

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
  { id: 'to_let', label: 'To-let' },
]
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
}

// Keep the listings that match every filter that is set. "Anyone" rooms match every "for whom".
export function filterListings(list: Listing[], f: Filters): Listing[] {
  const q = f.query?.trim().toLowerCase() ?? ''
  return list.filter(
    (l) =>
      l.kind === f.kind &&
      (!q || `${l.title} ${l.org} ${l.area}`.toLowerCase().includes(q)) &&
      (!f.field || l.field === f.field) &&
      (!f.workMode || l.work_mode === f.workMode) &&
      (!f.paidOnly || l.paid) &&
      (f.maxRent == null || (l.rent ?? Infinity) <= f.maxRent) &&
      (!f.forWhom || l.for_whom === f.forWhom || l.for_whom === 'anyone'),
  )
}

// "৳6,500 / month" for rooms, the pay label (or Unpaid) for work
export function priceLine(l: Listing) {
  if (l.kind === 'to_let') return l.rent != null ? `৳${l.rent.toLocaleString(moneyLocale())} / ${t('month')}` : ''
  return l.pay_label || (l.paid ? 'Paid' : 'Unpaid')
}

/** Where a listing's page lives: rooms are under To-let, jobs and internships under Jobs. */
export const listingPath = (l: { id: string; kind: ListingKind }) =>
  `${l.kind === 'to_let' ? '/to-let' : '/opportunities'}/${l.id}`
