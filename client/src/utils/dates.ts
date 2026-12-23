import { dateInZone, parseLocalDate } from './dateInput'
import { pluralize } from './pluralize'

const DAY_MS = 24 * 60 * 60 * 1000

// Locale-resolved long date ("12 March 2026" in en-GB, "March 12, 2026"
// in en-US) — matches how the rest of the app renders dates, which all
// defer to the reader's locale rather than pinning a format.
// Returns null for missing or unparseable input so callers can branch
// instead of rendering "Invalid Date".
export function formatLongDate(iso?: string | null): string | null {
  if (!iso) return null

  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null

  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
}

// "Today", "Yesterday", "16 days ago", then months from sixty days on. `today`
// is the date in `timeZone`, so both ends of the count are in one zone.
export function daysAgoLabel(iso: string, today: string, timeZone?: string | null): string {
  const then = parseLocalDate(dateInZone(iso, timeZone))
  const days = Math.round((parseLocalDate(today).getTime() - then.getTime()) / DAY_MS)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 60) return `${days} days ago`
  return `${pluralize(Math.round(days / 30), 'month')} ago`
}
