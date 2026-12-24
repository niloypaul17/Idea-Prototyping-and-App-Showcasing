// "Download my data": the chat messages I wrote. Event and private chats are locked, so this phone opens them here,
// one chat at a time; nothing is sent anywhere. Other people's messages are never included.
import { supabase } from './supabase'
import { isLocked, openTour } from './e2ee'
import { allRows, wordsOf } from './messageWords'

export type MyLine = { at: string; text: string }
export type MyChats = { name: string; lines: MyLine[]; shut: number }[]

type Row = { tour_id: string; kind: string; body: string; file_name: string | null; created_at: string; tour: { title: string; event_type: string } | null }

export async function myEventMessages(me: string): Promise<MyChats> {
  const rows = await allRows<Row>((a, b) =>
    supabase.from('tour_messages').select('tour_id, kind, body, file_name, created_at, tour:tours(title, event_type)').eq('author_id', me).neq('kind', 'system').order('created_at').order('id').range(a, b))
  const chats = new Map<string, Row[]>()
  for (const r of rows) chats.set(r.tour_id, [...(chats.get(r.tour_id) ?? []), r])
  const out: MyChats = []
  for (const [id, list] of chats) {
    const lock = await openTour(id, me).catch(() => null)
    const lines: MyLine[] = []
    let shut = 0
    for (const r of list) {
      const o = isLocked(r.body) ? await lock?.decrypt(r.body).catch(() => null) : { t: r.body, n: r.file_name ?? undefined }
      if (!o) { shut++; continue }
      const text = wordsOf(o) || (r.kind === 'text' ? '' : `(${r.kind === 'image' ? 'photo' : r.kind})`)
      if (text) lines.push({ at: r.created_at, text })
    }
    const t = list[0].tour
    out.push({ name: t?.event_type === 'direct' ? 'Private chat' : (t?.title ?? 'Chat'), lines, shut })
  }
  return out
}
