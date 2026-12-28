// Shapes of the rows and results the app reads from Supabase.

export type Category =
  | 'study'
  | 'campus'
  | 'relay'
  | 'ride'
  | 'tour'
  | 'adda'
  | 'work'
  | 'jobs'
  | 'urgent'
  | 'borrow'
  | 'lost'
  | 'relief'

export type PostStatus = 'open' | 'matched' | 'done' | 'cancelled'

export interface Profile {
  id: string
  full_name: string
  bio: string
  skills: string[]
  verified: boolean
  credits: number
  helps_given: number
  rating_sum: number
  rating_count: number
  created_at: string
  /** profile photo path in the avatars bucket, or null for initials */
  avatar?: string | null
}

// What anyone signed in may read about another person (the credit balance is private)
export type PublicProfile = Omit<Profile, 'credits'>

export interface Circle {
  id: string
  name: string
  kind: string
  code: string
  center_lat: number | null
  center_lng: number | null
}

export interface Post {
  id: string
  author_id: string
  circle_id: string
  type: 'ask' | 'offer'
  category: Category
  title: string
  body: string
  tags: string[]
  urgency: 'low' | 'normal' | 'high'
  credits: number
  minutes: number
  place_label: string
  approx_lat: number
  approx_lng: number
  status: PostStatus
  requester_id: string | null
  helper_id: string | null
  matched_via: string | null
  ai_drafted: boolean
  open_nearby?: boolean // shared with people nearby outside the circle (Quick scan)
  study_hint: string | null
  matched_at: string | null
  done_at: string | null
  created_at: string
  expires_at: string
  hidden_at?: string | null // set when an admin hid it after a report
  // relay posts only: where the item must go
  dest_label: string
  has_dest: boolean // the exact drop-off is in the vault, not on the post
  // relay safety: what is carried, and whether the relay is frozen by a dispute
  item_note: string
  item_value: number | null
  item_photo: string | null
  relay_frozen: boolean
  // safety: who may accept, and the public place to meet
  women_only: boolean
  meet_label: string
  meet_lat: number | null
  meet_lng: number | null
}

// One hop of a Relay Chain (table relay_hops)
export interface RelayHop {
  id: string
  post_id: string
  hop_no: number
  carrier_id: string
  pickup_label: string
  pickup_lat: number
  pickup_lng: number
  drop_label: string
  drop_lat: number
  drop_lng: number
  pickup_at: string
  drop_at: string
  credits: number
  status: 'asked' | 'accepted' | 'carrying' | 'delivered'
  picked_at: string | null
  delivered_at: string | null
}

export interface Message {
  id: string
  post_id: string
  sender_id: string
  body: string
  image_path: string | null
  created_at: string
}

export interface Trip {
  id: string
  user_id: string
  from_label: string
  from_lat: number
  from_lng: number
  to_label: string
  to_lat: number
  to_lng: number
  mode: 'walk' | 'rickshaw' | 'bike' | 'bus' | 'car'
  leaves_at: string
  repeat_daily: boolean
  active: boolean
  twins: boolean // Route Twins switched on for this trip
  twins_women_only: boolean
}

export interface Suggestion {
  user_id: string
  full_name: string
  verified: boolean
  rating: number | null
  skills: string[]
  eta_min: number
  detour_m: number
  via: 'on_the_way' | 'nearby'
  reason: string
  score: number
}

export interface LedgerRow {
  id: string
  post_id: string | null
  amount: number
  kind: 'welcome' | 'hold' | 'refund' | 'earn' | 'bonus_day' | 'bonus_week' | 'tour'
  note: string
  created_at: string
}

// What the ai-writer Edge Function returns
export interface AiCard {
  type: 'ask' | 'offer'
  category: Category
  title: string
  description: string
  tags: string[]
  urgency: 'low' | 'normal' | 'high'
  minutes: number
  credits: number
  place: string
  relay_from: string
  relay_to: string
  safety: 'ok' | 'caution' | 'block'
  safety_reason: string
  study_hint: string
  language: 'bn' | 'en' | 'mixed'
}

export interface LatLng {
  lat: number
  lng: number
}

// Tours (migration 20261205090000_tours.sql): plan a trip with friends
export interface Tour {
  id: string
  created_by: string | null
  title: string
  entry?: 'old' | 'open' | 'private' // who may come in (EventEntry.tsx)
  circle_id?: string | null // an open event shows on this community's Events page
  event_type?: 'tour' | 'party' | 'study' | 'other' | 'direct'
  destination: string | null // always there for a tour
  start_date: string | null // 'YYYY-MM-DD'
  end_date: string | null
  budget?: number | null // taka in all, a note only
  meet_label: string | null
  meet_lat: number | null
  meet_lng: number | null
  meet_at: string | null
  invite_code: string
  status: 'planning' | 'done' | 'cancelled'
  completed_at: string | null
  created_at: string
  /** the chosen destination on the map (from bd_places) */
  dest_lat?: number | null
  dest_lng?: number | null
  /** end-to-end encryption: the newest chat key version (0 = none yet) */
  key_version?: number
  /** the chat's background and one-tap emoji, shared by everyone in the tour */
  chat_bg?: string
  chat_emoji?: string
}

export interface TourMember {
  tour_id: string
  user_id: string
  role: 'owner' | 'moderator' | 'member'
  joined_at: string
  confirmed_done: boolean
  rsvp?: 'going' | 'maybe' | 'no' | null
  extra_guests?: number
  food_choice?: string | null
  profiles?: { full_name: string; avatar?: string | null } | null
}

export interface TourItem {
  id: string
  tour_id: string
  kind: 'plan' | 'check' | 'food' | 'task' | 'link'
  qty?: number | null // food: for one person
  unit?: string | null
  url?: string | null
  position?: number | null // the group's own order
  day: string | null
  at_time: string | null // 'HH:MM:SS'
  text: string
  assigned_to: string | null
  done: boolean
  created_by: string | null
  created_at: string
}

export interface TourCost {
  id: string
  tour_id: string
  paid_by: string
  amount: number
  note: string
  created_by: string | null
  created_at: string
}
