// The list of my chats (private ones and event chats) and what I can do with one. All through database
// functions (supabase/migrations/20270103090000_private_chat.sql, pins: 20270104090000_event_pin.sql). The words are locked, so a list row
// says "Photo" or "New message", never the text.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { t } from './i18n'

export type ChatRow = {
  id: string; event_type: 'tour' | 'party' | 'study' | 'other' | 'direct'; title: string
  other_id: string | null; other_name: string | null; other_avatar: string | null
  last_at: string; last_kind: string | null; last_tag: string | null; last_mine: boolean | null
  unread: number; muted: boolean; archived: boolean; can_write: boolean
  pinned_at: string | null // pinned to the top of my Events page
}

export async function myChats(only?: string): Promise<ChatRow[]> {
  const { data, error } = await supabase.rpc('my_chats', only ? { p_tour: only } : {})
  if (error) throw error
  return (data ?? []) as ChatRow[]
}

/** The chat with this person (made the first time). */
export async function openDirect(other: string): Promise<string> {
  const { data, error } = await supabase.rpc('open_direct', { p_other: other })
  if (error) throw error
  return data as string
}

export async function setChatPrefs(id: string, p: { muted?: boolean; archived?: boolean; pinned?: boolean }) {
  const { error } = await supabase.rpc('set_chat_prefs', { p_tour: id, p_muted: p.muted ?? null, p_archived: p.archived ?? null, p_pinned: p.pinned ?? null })
  if (error) throw error
  chatsChanged()
}

export const chatName = (c: ChatRow) => (c.event_type === 'direct' ? (c.other_name ?? t('Someone who left')) : c.title)
export const chatLink = (c: Pick<ChatRow, 'id' | 'event_type'>) => (c.event_type === 'direct' ? `/messages/${c.id}` : `/events/${c.id}`)

/** One line about the newest message, without its words. */
export function lastLine(c: ChatRow): string {
  if (!c.last_kind) return t('No messages yet')
  const what =
    c.last_tag === 'call' ? t('Call') : c.last_kind === 'image' ? t('Photo') : c.last_kind === 'voice' ? t('Voice note') : c.last_kind === 'file' ? t('File') : c.unread && !c.last_mine ? t('New message') : t('Message')
  return c.last_mine ? t('You: {what}', { what }) : what
}

// A new message came or a chat was read: the badge and the list ask again.
const CHANGED = 'hm-chats'
export const chatsChanged = () => window.dispatchEvent(new Event(CHANGED))
export function useChatsChanged(run: () => void) {
  useEffect(() => {
    window.addEventListener(CHANGED, run)
    return () => window.removeEventListener(CHANGED, run)
  }, [run])
}

/** How many of my chats have something new (muted ones do not count). */
export function useUnreadChats(where: string): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    let live = true
    const ask = () => void supabase.rpc('unread_chats').then(({ data }) => live && setN(Number(data ?? 0)))
    ask()
    window.addEventListener(CHANGED, ask)
    return () => {
      live = false
      window.removeEventListener(CHANGED, ask)
    }
  }, [where])
  return n
}
