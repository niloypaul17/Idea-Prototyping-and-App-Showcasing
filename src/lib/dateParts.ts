// The three typed date boxes (components/DateBoxes.tsx): day, month, year <-> "YYYY-MM-DD".

/** "YYYY-MM-DD", or '' while unfinished or not a real date (31 February). */
export function joinDate(day: string, month: string, year: string): string {
  if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^(19|20|21)\d\d$/.test(year)) return ''
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const d = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : ''
}

/** ['05', '12', '2026'] from "2026-12-05"; three empty boxes for anything else. */
export function splitDate(iso: string): [string, string, string] {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso)
  return m ? [m[3], m[2], m[1]] : ['', '', '']
}
