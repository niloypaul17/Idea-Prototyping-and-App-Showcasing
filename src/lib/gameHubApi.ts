// Talking to Supabase for the games hub (kept apart from gameHub.ts so that file stays plain and testable).
import { supabase } from './supabase'
import { MAX_HTML, type HubGame } from './gameHub'

export const mediaUrl = (path: string | null) =>
  path ? supabase.storage.from('game-media').getPublicUrl(path).data.publicUrl : ''

export async function uploadTo(bucket: 'game-media' | 'game-files', path: string, file: Blob, contentType: string) {
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType, upsert: true })
  if (error) throw error
}

/** A signed link (2 minutes) for a download of an approved game, or the owner's/admin's own. */
export async function downloadUrl(path: string, name: string): Promise<string> {
  const { data, error } = await supabase.storage.from('game-files').createSignedUrl(path, 120, { download: name })
  if (error || !data) throw error ?? new Error('Download not available')
  return data.signedUrl
}

/** The html text of a browser game (to be shown only inside the sandboxed player). */
export async function loadHtml(g: Pick<HubGame, 'web_file'>): Promise<string> {
  if (!g.web_file) throw new Error('This game has no browser version')
  const { data, error } = await supabase.storage.from('game-files').download(g.web_file)
  if (error || !data) throw error ?? new Error('Could not load the game')
  if (data.size > MAX_HTML) throw new Error('The game file is too big')
  return await data.text()
}
