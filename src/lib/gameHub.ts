// Community games hub: the shared types, labels and small helpers (the rules themselves live in the database,
// migrations 20261220090000_game_hub.sql and 20270105090000_game_drafts.sql; the client only mirrors them to give friendly messages early).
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

/** More for the page, written on a computer. Plain text only; reviewed like the rest. */
export type GameExtra = { banner?: string; features?: string[]; controls?: string; credits?: string; trailer?: string }

/** How the page looks: fixed choices, so a change is live at once. The first of each is the normal one. */
export const LOOKS = {
  layout: [{ id: 'classic', label: 'Classic' }, { id: 'side', label: 'Side by side' }, { id: 'poster', label: 'Poster' }],
  font: [{ id: 'clean', label: 'Clean' }, { id: 'soft', label: 'Soft' }, { id: 'code', label: 'Code' }],
  button: [{ id: 'solid', label: 'Solid' }, { id: 'outline', label: 'Outline' }, { id: 'soft', label: 'Light' }],
  shots: [{ id: 'grid', label: 'Grid' }, { id: 'row', label: 'One row' }, { id: 'big', label: 'First one big' }],
} as const
export type GameLook = { [K in keyof typeof LOOKS]?: (typeof LOOKS)[K][number]['id'] }
export const FONTS = { clean: 'var(--font-sans)', soft: "'Anek Bangla Variable', var(--font-sans)", code: 'var(--font-mono)' }
/** The look with every choice filled in; anything unknown becomes the normal one. */
export function lookOf(look: GameLook | null | undefined): Required<GameLook> {
  const pick = (k: keyof typeof LOOKS) => (LOOKS[k].some((x) => x.id === look?.[k]) ? look![k] : LOOKS[k][0].id)
  return { layout: pick('layout'), font: pick('font'), button: pick('button'), shots: pick('shots') } as Required<GameLook>
}

export const STATUS_LABEL = { pending: 'Waiting for review', approved: 'Live', rejected: 'Not accepted', removed: 'Removed' }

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
  external_url: string | null // the first of links, for older apps
  links: string[]
  extra: GameExtra
  look: GameLook
  whats_new: string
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

/** An edit of a live game that waits for review. `data` has the reviewed parts of HubGame, as they will be. */
export type GameDraft = {
  game_id: string
  data: Partial<HubGame>
  status: 'pending' | 'rejected'
  reject_reason: string
  scan_status: HubGame['scan_status']
  scan_note: string
  updated_at: string
}
export const withDraft = (g: HubGame, d: GameDraft): HubGame => ({ ...g, ...d.data, scan_status: d.scan_status, scan_note: d.scan_note })

const PARTS: { k: keyof HubGame; label: string }[] = [
  { k: 'title', label: 'Title' }, { k: 'tagline', label: 'One line about it' }, { k: 'description', label: 'Description' }, { k: 'genre', label: 'Type' },
  { k: 'platforms', label: 'Platforms' }, { k: 'tags', label: 'Tags' },
  { k: 'version', label: 'Version' }, { k: 'whats_new', label: 'What is new' }, { k: 'cover_path', label: 'Cover picture' }, { k: 'shots', label: 'Screenshots' },
  { k: 'web_file', label: 'Browser game' }, { k: 'dl_file', label: 'Download' }, { k: 'links', label: 'Links' },
]
const EXTRAS: { k: keyof GameExtra; label: string }[] = [
  { k: 'banner', label: 'Wide banner' }, { k: 'features', label: 'Features' }, { k: 'controls', label: 'Controls' }, { k: 'credits', label: 'Credits' }, { k: 'trailer', label: 'Trailer' },
]
const said = (v: unknown) => (Array.isArray(v) ? v.join(', ') : String(v ?? ''))

/** What an edit changes, for the admin: old and new words, or just "new file" for files and pictures. */
export function changesOf(g: HubGame, data: Partial<HubGame>): { label: string; from: string; to: string; file: boolean }[] {
  const row = (label: string, a: unknown, b: unknown, file: boolean) => (said(a) === said(b) ? [] : [{ label, from: said(a), to: said(b), file }])
  return [
    ...PARTS.flatMap(({ k, label }) => row(label, g[k], data[k], /_path|_file|shots/.test(k))),
    ...EXTRAS.flatMap(({ k, label }) => row(label, g.extra?.[k], data.extra?.[k], k === 'banner')),
  ]
}

// ---------- links ----------
// the same list as hub_link_ok in the database
const SITES: [string, string][] = [
  ['itch.io', 'itch.io'], ['store.steampowered.com', 'Steam'], ['store.epicgames.com', 'Epic Games'], ['gog.com', 'GOG'],
  ['play.google.com', 'Google Play'], ['apps.apple.com', 'App Store'], ['testflight.apple.com', 'TestFlight'], ['apps.microsoft.com', 'Microsoft Store'],
  ['github.com', 'GitHub'], ['gitlab.com', 'GitLab'], ['gamejolt.com', 'Game Jolt'], ['newgrounds.com', 'Newgrounds'],
  ['drive.google.com', 'Google Drive'], ['dropbox.com', 'Dropbox'], ['mediafire.com', 'MediaFire'],
]
export const MAX_LINKS = 4
/** The name of the site a game link goes to, or null when that site is not on the list. */
export function siteName(link: string): string | null {
  try {
    const u = new URL(link)
    if (u.protocol !== 'https:' || u.username || u.port || link.length > 300) return null
    return SITES.find(([host]) => u.hostname === host || u.hostname.endsWith(`.${host}`))?.[1] ?? null
  } catch {
    return null
  }
}
export const trailerOk = (link: string) =>
  /^https:\/\/((www\.|m\.)?youtube\.com\/(watch\?v=|shorts\/)[\w-]{6,20}|youtu\.be\/[\w-]{6,20}|vimeo\.com\/\d{6,12})([?&][\w=&.-]{0,80})?$/.test(link)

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
  if (f.size > MAX_DOWNLOAD) return { ok: false, message: 'Downloads can be up to 45 MB. For bigger games, add a link to your game’s page instead.' }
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
