import { describe, expect, it } from 'vitest'
import { daysAgoLabel, formatLongDate } from '../../../src/utils/date/format'

describe('formatLongDate', () => {
  it('formats an ISO date in the reader locale', () => {
    const expected = new Date('2026-03-12').toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    expect(formatLongDate('2026-03-12')).toBe(expected)
  })

  it('returns null for missing input', () => {
    expect(formatLongDate(null)).toBeNull()
    expect(formatLongDate(undefined)).toBeNull()
    expect(formatLongDate('')).toBeNull()
  })

  it('returns null rather than "Invalid Date" for unparseable input', () => {
    expect(formatLongDate('not-a-date')).toBeNull()
  })
})

describe('daysAgoLabel', () => {
  it.each([
    ['2026-12-23T08:00:00Z', 'Today'],
    ['2026-12-22T23:59:00Z', 'Yesterday'],
    ['2026-12-07T08:00:00Z', '16 days ago'],
    ['2026-10-25T08:00:00Z', '59 days ago'],
    ['2026-10-24T08:00:00Z', '2 months ago'],
  ])('reads %s as %s', (iso, label) => {
    expect(daysAgoLabel(iso, '2026-12-23', 'UTC')).toBe(label)
  })

  it('takes the day the moment fell on in the given zone', () => {
    expect(daysAgoLabel('2026-12-22T23:30:00Z', '2026-12-23', 'Asia/Tokyo')).toBe('Today')
    expect(daysAgoLabel('2026-12-23T03:00:00Z', '2026-12-23', 'America/New_York')).toBe('Yesterday')
  })
})
