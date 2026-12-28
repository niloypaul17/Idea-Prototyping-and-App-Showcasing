// People: search, follow, handshake (only inside a shared community), private account. All through database functions
// (supabase/migrations/20261228100000_people_stories.sql).
import { didSomething } from './push'
import { supabase } from './supabase'

export type Relation = 'self' | 'handshake' | 'handshake_sent' | 'handshake_incoming' | 'following' | 'follow_sent' | 'none'
export type Person = { id: string; full_name: string; avatar: string | null; is_private: boolean; relation: Relation; same_community: boolean }
export type Request = { kind: 'handshake' | 'follow'; user_id: string; full_name: string; avatar: string | null; created_at: string }
export type ProfileView = {
  id: string; full_name: string; avatar: string | null; bio: string; is_private: boolean; verified: boolean
  relation: Relation; same_community: boolean; can_view: boolean; followers: number; handshakes: number; posts: number
  // missing until the database has migration 20261229090000
  cover?: string | null; work?: string; town?: string; links?: { label: string; url: string }[]; joined?: string; helps?: number
}

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw error
  return data as T
}
export const searchPeople = (q: string) => call<Person[]>('search_people', { p_q: q })
export const myHandshakes = () => call<Pick<Person, 'id' | 'full_name' | 'avatar'>[]>('my_handshakes')
export const peopleRequests = () => call<Request[]>('people_requests')
export const getProfile = async (id: string) => (await call<ProfileView[]>('profile_view', { p_user: id }))[0] ?? null
export const follow = (id: string) => call<string>('follow_user', { p_target: id })
export const unfollow = (id: string) => call<void>('unfollow_user', { p_target: id })
export const shake = async (id: string) => {
  const r = await call<string>('request_handshake', { p_target: id })
  didSomething()
  return r
}
export const removeShake = (id: string) => call<void>('remove_handshake', { p_other: id })
export const answerShake = (id: string, accept: boolean) => call<void>('respond_handshake', { p_other: id, p_accept: accept })
export const answerFollow = (id: string, accept: boolean) => call<void>('respond_follow', { p_follower: id, p_accept: accept })
export const setPrivate = (on: boolean) => call<void>('set_account_private', { p_private: on })
