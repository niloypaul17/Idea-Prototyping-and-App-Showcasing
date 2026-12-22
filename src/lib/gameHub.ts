// Community games hub: the shared types, labels and small helpers (the rules themselves live in the database,
// migration 20261220090000_game_hub.sql; the client only mirrors them to give friendly messages early).
import { t } from './i18n.ts'

export const PLATFORMS = [
  { id: 'web', label: 'Play in browser' },
  { id: 'windows', label: 'Windows' },
  { id: 'macos', label: 'macOS' },
  { id: 'linux', label: 'Linux' },
  { id: 'android', label: 'Android' },
  { id: 'ios', label: 'iPhone / iPad' },
] as const
export type PlatformId = (typeof PLATFORMS)[number]['id']
export const platformLabel = (id: string) => t(PLATFORMS.find((p) => p.id === id)?.label ?? id)

export const GENRES = ['action', 'puzzle', 'adventure', 'platformer', 'racing', 'strategy', 'sports', 'story', 'educational', 'other'] as const

export type HubGame = {
  id: string
  circle_id: string | null // the community it is posted under (null = everyone)
  owner_id: string
  title: string
  tagline: string
  description: string
  genre: string
  platforms: PlatformId[]
  tags: string[]
  version: string
  theme: { bg?: string; accent?: string }
  cover_path: string | null
  shots: string[]
  web_file: string | null
  dl_file: string | null
  dl_name: string | null
  dl_size: number | null
  external_url: string | null
  scan_status: 'none' | 'clean' | 'flagged' | 'error'
  scan_note: string
  status: 'pending' | 'approved' | 'rejected' | 'removed'
  reject_reason: string
  plays: number
  rating_sum: number
  rating_count: number
  created_at: string
  updated_at: string
}

export const MAX_HTML = 6 * 1024 * 1024 // one html file, 6 MB
export const MAX_DOWNLOAD = 45 * 1024 * 1024 // zip or apk, 45 MB (the free storage limit is 50 MB per file)
export const MAX_IMAGE = 2 * 1024 * 1024

export const rating = (g: Pick<HubGame, 'rating_sum' | 'rating_count'>) =>
  g.rating_count ? Math.round((10 * g.rating_sum) / g.rating_count) / 10 : null

/** Letters on a page of this colour: black or white, whichever reads better. */
export function readableOn(hex: string): '#111111' | '#ffffff' {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return '#111111'
  const n = parseInt(m[1], 16)
  const lin = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
  return lum > 0.35 ? '#111111' : '#ffffff'
}

/** Page colours of a game page, safe to put into a style attribute. */
export function pageTheme(t: HubGame['theme'] | undefined) {
  const ok = (v: string | undefined, d: string) => (v && /^#[0-9a-f]{6}$/i.test(v) ? v : d)
  const bg = ok(t?.bg, '#fafaf7')
  const accent = ok(t?.accent, '#0f6b4f')
  return { bg, fg: readableOn(bg), accent, onAccent: readableOn(accent) }
}

export type FileCheck = { ok: true } | { ok: false; message: string }

export function checkHtml(f: File): FileCheck {
  if (!/\.html?$/i.test(f.name)) return { ok: false, message: 'The browser game must be one .html file.' }
  if (f.size > MAX_HTML) return { ok: false, message: 'The html file can be up to 6 MB. Put images and sounds inside it, or use a download instead.' }
  return { ok: true }
}
export function checkDownload(f: File): FileCheck {
  if (!/\.(zip|apk)$/i.test(f.name)) return { ok: false, message: 'Downloads must be .zip or .apk. Put other files inside a zip.' }
  if (f.size > MAX_DOWNLOAD) return { ok: false, message: 'Downloads can be up to 45 MB. For bigger games, add a link to itch.io, GitHub or Google Drive.' }
  return { ok: true }
}
export function checkImage(f: File): FileCheck {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return { ok: false, message: 'Pictures must be JPG, PNG or WebP.' }
  if (f.size > MAX_IMAGE) return { ok: false, message: 'Pictures can be up to 2 MB.' }
  return { ok: true }
}

/** Where a file goes in storage: <my id>/<game folder>/<safe name>. Matches the database rule. */
export function storagePath(me: string, folder: string, name: string): string {
  const safe = name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-80) || 'file'
  return `${me}/${folder}/${safe}`
}

export const formatSize = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
