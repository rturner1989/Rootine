import { afterEach, describe, expect, it, vi } from 'vitest'
import type { JournalEntry } from '../../../src/types/journal'
import { groupEntriesByDay } from '../../../src/utils/journal/grouping'
import { waterEntry } from '../../helpers/journal'

function isoAt(daysAgo: number, hours = 12, minutes = 0): string {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  date.setHours(hours, minutes, 0, 0)
  return date.toISOString()
}

describe('groupEntriesByDay', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('returns an empty array for empty input', () => {
    expect(groupEntriesByDay([])).toEqual([])
  })

  it('groups entries by their local date', () => {
    const entries = [
      waterEntry('a', isoAt(2, 9, 0)),
      waterEntry('b', isoAt(2, 17, 30)),
      waterEntry('c', isoAt(0, 8, 0)),
    ]
    const groups = groupEntriesByDay(entries)

    expect(groups).toHaveLength(2)
    expect(groups[0].entries.map((entry) => entry.id)).toEqual(['a', 'b'])
    expect(groups[1].entries.map((entry) => entry.id)).toEqual(['c'])
  })

  it('labels today and yesterday with a relative word + absolute date', () => {
    const groups = groupEntriesByDay([waterEntry('today', isoAt(0, 10)), waterEntry('yesterday', isoAt(1, 10))])

    const relatives = groups.map((group) => group.relativeLabel)
    expect(relatives).toContain('Today')
    expect(relatives).toContain('Yesterday')
    // Absolute date sits alongside the relative word.
    expect(groups[0].dateLabel).toMatch(/[A-Za-z]/)
  })

  it('still finds yesterday on the 25-hour day the clocks go back', () => {
    vi.stubEnv('TZ', 'Europe/London')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-25T23:30:00Z'))

    expect(groupEntriesByDay([waterEntry('a', '2026-10-24T12:00:00Z')])[0].relativeLabel).toBe('Yesterday')
  })

  it('labels older days with a weekday relative word + day/month date', () => {
    const groups = groupEntriesByDay([waterEntry('old', isoAt(10, 10))])

    expect(groups[0].relativeLabel).not.toBe('Today')
    expect(groups[0].relativeLabel).not.toBe('Yesterday')
    expect(groups[0].relativeLabel).toMatch(/[A-Za-z]/)
    expect(groups[0].dateLabel).toMatch(/[A-Za-z]/)
  })

  it('skips entries with no occurred_at', () => {
    // occurred_at: null exercises the runtime guard for malformed/legacy data;
    // the schema-derived type requires a string, hence the unknown-mediated cast.
    const groups = groupEntriesByDay([
      waterEntry('valid', isoAt(0, 10)),
      { ...waterEntry('missing'), occurred_at: null } as unknown as JournalEntry,
    ])

    expect(groups).toHaveLength(1)
    expect(groups[0].entries).toHaveLength(1)
  })
})
