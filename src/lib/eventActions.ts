// What someone can do with a whole event, from its own page (LeaveActions in Tour.tsx) and from the menu of
// its card (EventMenu.tsx): share the invite, leave, cancel, clear the chat, delete. The database checks the rights.
import type { TourLock } from './e2ee'
import { inviteLink } from './tours'
import { supabase } from './supabase'
import { t } from './i18n'
import type { Tour } from '../types'

export type EndAction = 'leave' | 'delete' | 'cancel' | 'clear'

export const END_ASK: Record<EndAction, string> = {
  leave: 'Leave this event? You can join again with the code while it is still planned. The chat gets a new key, so you will not see new messages. If you are the admin, the role passes to someone else, or the event ends if you are the last one.',
  delete: 'Delete this event for everyone? Its lists, costs, chat and files go too.',
  cancel: 'Cancel this event? Everyone is told. The chat and lists stay, read-only.',
  clear: 'Delete the whole chat for everyone, with every photo, voice note and file?',
}
export const END_BUTTON: Record<EndAction, string> = { leave: 'Leave', delete: 'Delete event', cancel: 'Cancel event', clear: 'Delete chat' }
const RPC: Record<EndAction, string> = { leave: 'leave_tour', delete: 'delete_tour', cancel: 'cancel_tour', clear: 'clear_tour_chat' }

/** The event's files in storage. The database can't remove these by itself. */
async function removeFiles(id: string) {
  for (;;) {
    const { data } = await supabase.storage.from('tour-files').list(id, { limit: 100 })
    if (!data?.length) return
    const { error } = await supabase.storage.from('tour-files').remove(data.map((f) => `${id}/${f.name}`))
    if (error) return
  }
}

export async function endAction(what: EndAction, id: string, isOwner: boolean, members: number) {
  // the last person out ends the group, so its files go first
  if (what === 'delete' || what === 'clear' || (what === 'leave' && isOwner && members === 1)) await removeFiles(id)
  return supabase.rpc(RPC[what], { p_tour: id })
}

/** Share the invite link (the phone's share sheet), or copy it on a computer. Returns a short note. */
export async function shareInvite(tour: Pick<Tour, 'title' | 'invite_code'>, lock: TourLock | null): Promise<string> {
  const secret = (await lock?.inviteSecret().catch(() => '')) ?? ''
  const link = inviteLink(window.location.origin, tour.invite_code, secret)
  if (typeof navigator.share === 'function') {
    await navigator.share({ title: tour.title, text: t('Join “{title}” on Haatmilao (code {code}): {link}', { title: tour.title, code: tour.invite_code, link }), url: link }).catch(() => {})
    return ''
  }
  await navigator.clipboard.writeText(link).catch(() => {})
  return t('Invite link copied')
}
