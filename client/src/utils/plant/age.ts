import { pluralize } from '../pluralize'

const DAY_MS = 1000 * 60 * 60 * 24

// UTC throughout: acquired_at is a bare date, which Date parses as UTC
// midnight, so local getters would shift it a day west of Greenwich.
function wholeMonthsBetween(start: Date, end: Date): number {
  const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + (end.getUTCMonth() - start.getUTCMonth())
  return end.getUTCDate() < start.getUTCDate() ? months - 1 : months
}

function yearsAndMonths(totalMonths: number): string {
  const years = Math.floor(totalMonths / 12)
  const months = totalMonths % 12
  const yearPart = pluralize(years, 'yr')
  return months === 0 ? yearPart : `${yearPart} ${months} mo`
}

// How long a plant has been with its owner, from the date the server sends
// (acquired_at, falling back to created_at): "3 days", "5 weeks", "4 months",
// then "1 yr 3 mo" / "2 yrs" once a month count stops reading at a glance.
export function plantAgeLabel(anchor: string, now: Date = new Date()): string {
  const start = new Date(anchor)
  const days = Math.floor((now.getTime() - start.getTime()) / DAY_MS)
  if (days < 7) return pluralize(Math.max(days, 1), 'day')
  if (days < 60) return pluralize(Math.floor(days / 7), 'week')

  const months = wholeMonthsBetween(start, now)
  if (months < 12) return pluralize(months, 'month')
  return yearsAndMonths(months)
}
