// Forward a message to another of my chats: it is opened here and locked again with the other chat's key.
import { useEffect, useState } from 'react'
import { Avatar, EmptyState, Notice, Spinner } from '../ui'
import { Sheet } from '../Sheet'
import { chatName, myChats, type ChatRow } from '../../lib/chats'
import { openTour, type ChatPayload, type TourLock } from '../../lib/e2ee'
import { errorText, supabase } from '../../lib/supabase'
import type { TourMessage } from './TourChat'
import { t } from '../../lib/i18n'

/** Pick one of my chats; `send` gets its lock. Also used to send a post (feed/PostTools.tsx). */
export function ChatPick({ title, me, not, send, onClose }: { title: string; me: string; not?: string; send: (c: ChatRow, lock: TourLock) => Promise<void>; onClose: (sentTo?: string) => void }) {
  const [chats, setChats] = useState<ChatRow[] | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    myChats().then((l) => setChats(l.filter((c) => c.can_write && c.id !== not)), (e) => (setChats([]), setError(errorText(e))))
  }, [not])

  async function pick(c: ChatRow) {
    setBusy(c.id)
    setError('')
    try {
      const other = await openTour(c.id, me)
      // a chat this phone never opened: ask for its key first, like the chat page does (about 5 seconds at most)
      for (let i = 0; i < 5 && other.version === null; i++) {
        if (i) await new Promise((r) => setTimeout(r, 1200))
        await other.sync()
      }
      await send(c, other)
      onClose(chatName(c))
    } catch (e) {
      setError(errorText(e))
      setBusy('')
    }
  }

  return (
    <Sheet title={title} onClose={() => onClose()}>
      {error && <Notice>{error}</Notice>}
      {!chats ? <Spinner /> : chats.length === 0 ? <EmptyState title={t('No other chats yet')} /> : (
        <ul className="chat-menu">
          {chats.map((c) => (
            <li key={c.id}>
              <button type="button" disabled={Boolean(busy)} onClick={() => void pick(c)}>
                <Avatar name={chatName(c)} photo={c.other_avatar} size={34} />
                <span className="min-w-0 flex-1 truncate text-left">{chatName(c)}</span>
                {busy === c.id && <span className="text-sm text-ink-700">{t('Sending…')}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}

export function ForwardSheet({ message, payload, lock, me, onClose }: { message: TourMessage; payload: ChatPayload; lock: TourLock; me: string; onClose: (sentTo?: string) => void }) {
  async function send(c: ChatRow, other: TourLock) {
    let file: { p_file_path: string; p_file_size: number } | null = null
    if (message.file_path) {
      const { data } = await supabase.storage.from('tour-files').download(message.file_path)
      const plain = data && (await lock.decryptFile(data, message.body))
      if (!plain) throw new Error('This file could not be opened on this device.')
      const locked = await other.encryptFile(plain)
      const path = `${c.id}/${crypto.randomUUID()}.bin`
      const up = await supabase.storage.from('tour-files').upload(path, locked, { contentType: 'application/octet-stream' })
      if (up.error) throw up.error
      file = { p_file_path: path, p_file_size: locked.size }
    }
    const { error } = await supabase.rpc('send_tour_message', {
      p_tour: c.id, p_kind: message.kind, p_body: await other.encrypt({ t: payload.t, n: payload.n, fw: true }), p_mime: file ? message.mime : null, ...file,
    })
    if (error) {
      if (file) await supabase.storage.from('tour-files').remove([file.p_file_path])
      throw error
    }
  }
  return <ChatPick title={t('Forward to')} me={me} not={message.tour_id} send={send} onClose={onClose} />
}
