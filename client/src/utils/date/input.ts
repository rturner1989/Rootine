// Local-date helpers for native <input type="date"> values.
// The native picker emits + accepts "YYYY-MM-DD" strings in the user's
// LOCAL calendar — we deliberately don't go through Date.toISOString(),
// which is UTC and would shift the date by ±1 in non-UTC timezones late
// in the day.

// Pass the user's profile timezone so "today" is the same day the server
// schedules against, even on a device set to another zone.
export function todayISO(timeZone?: string | null): string {
  const now = new Date()
  if (!timeZone) return formatLocalDate(now)

  return formatZonedDate(now, timeZone) ?? formatLocalDate(now)
}

export function formatLocalDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// Local midnight: `new Date('YYYY-MM-DD')` reads UTC, a day early west of it.
export function parseLocalDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day)
}

// Milliseconds until the next midnight in `timeZone` (the device's when
// omitted), for re-reading "today" the moment the date turns over.
export function msUntilMidnight(timeZone?: string | null): number {
  const now = new Date()
  const [hours, minutes, seconds] = zonedClock(now, timeZone)
  const elapsedMs = ((hours * 60 + minutes) * 60 + seconds) * 1000 + now.getMilliseconds()
  return 24 * 60 * 60 * 1000 - elapsedMs
}

export function browserTimeZone(): string | undefined {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined
}

// 0 to 23, on the clock of `timeZone` (the device's when omitted).
export function currentHour(timeZone?: string | null): number {
  return zonedClock(new Date(), timeZone)[0]
}

// The YYYY-MM-DD an ISO timestamp falls on, in `timeZone` (the device's when
// omitted).
export function dateInZone(iso: string, timeZone?: string | null): string {
  const date = new Date(iso)
  return (timeZone ? formatZonedDate(date, timeZone) : null) ?? formatLocalDate(date)
}

function formatZonedDate(date: Date, timeZone: string): string | null {
  const parts = zonedParts(date, timeZone, { year: 'numeric', month: '2-digit', day: '2-digit' })
  if (!parts) return null

  return `${parts.year}-${parts.month}-${parts.day}`
}

function zonedClock(date: Date, timeZone?: string | null): [number, number, number] {
  const parts = timeZone
    ? zonedParts(date, timeZone, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    : null
  if (!parts) return [date.getHours(), date.getMinutes(), date.getSeconds()]

  return [Number(parts.hour), Number(parts.minute), Number(parts.second)]
}

// Building a formatter is the slow part, and the day is re-read on every focus.
const formatters = new Map<string, Intl.DateTimeFormat>()

// A zone the runtime doesn't know throws a RangeError; callers fall back to
// the device clock rather than break the page.
function zonedParts(
  date: Date,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
): Partial<Record<Intl.DateTimeFormatPartTypes, string>> | null {
  const cacheKey = `${timeZone}|${Object.keys(options).join(',')}`
  try {
    let formatter = formatters.get(cacheKey)
    if (!formatter) {
      formatter = new Intl.DateTimeFormat('en-GB', { ...options, timeZone })
      formatters.set(cacheKey, formatter)
    }
    const parts = formatter.formatToParts(date)
    return Object.fromEntries(parts.map((part) => [part.type, part.value]))
  } catch {
    return null
  }
}
