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
}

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
  study_hint: string | null
  matched_at: string | null
  done_at: string | null
  created_at: string
  expires_at: string
  // relay posts only: where the item must go
  dest_label: string
  dest_lat: number | null
  dest_lng: number | null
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
  kind: 'welcome' | 'hold' | 'refund' | 'earn' | 'bonus_day' | 'bonus_week'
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
