// Report and block: the words the app shows, kept in one place.
// The values match the database (migration 20261206100000_moderation.sql), which checks them again.

export type ReportKind = 'post' | 'message' | 'listing' | 'tour' | 'place_question' | 'user' | 'feed_post' | 'feed_comment' | 'hub_comment'
export type ReportReason = 'spam' | 'scam' | 'harassment' | 'unsafe' | 'banned_item' | 'other'

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: 'spam', label: 'Spam or ads' },
  { value: 'scam', label: 'Scam or asking for money' },
  { value: 'harassment', label: 'Harassment or hate' },
  { value: 'unsafe', label: 'Unsafe meet-up' },
  { value: 'banned_item', label: "Banned item (cash, weapons, drugs, someone else's documents)" },
  { value: 'other', label: 'Something else' },
]

export const NOTE_MAX = 280

// null when the note is fine, else what to tell the person
export function noteError(note: string): string | null {
  return note.length > NOTE_MAX ? 'Keep it under 280 characters' : null
}

const KIND_LABELS: Record<ReportKind, string> = {
  post: 'request',
  message: 'message',
  listing: 'listing',
  tour: 'tour',
  place_question: 'question',
  user: 'person',
  feed_post: 'post',
  feed_comment: 'comment',
  hub_comment: 'comment',
}

export function kindLabel(kind: ReportKind): string {
  return KIND_LABELS[kind]
}

export function reasonLabel(reason: string): string {
  return REPORT_REASONS.find((r) => r.value === reason)?.label ?? reason
}
