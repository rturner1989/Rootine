import { afterEach, describe, expect, it, vi } from 'vitest'
import { msUntilMidnight, parseLocalDate, todayISO } from '../../../src/utils/date/input'

describe('dateInput', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("reads today in the given timezone, whatever the device's", () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-06-10T13:00:00Z'))

    expect(todayISO('Pacific/Auckland')).toBe('2026-06-11')
    expect(todayISO('America/Los_Angeles')).toBe('2026-06-10')
  })

  it('falls back to the device clock for a zone the runtime does not know', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 5, 10, 9, 0))

    expect(todayISO('Mars/Olympus_Mons')).toBe('2026-06-10')
  })

  it("counts down to the zone's next midnight", () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-06-10T11:30:00Z'))

    expect(msUntilMidnight('Pacific/Auckland')).toBe(30 * 60 * 1000)
  })
})

describe('parseLocalDate', () => {
  it("is that day's local midnight", () => {
    expect(parseLocalDate('2026-03-01')).toEqual(new Date(2026, 2, 1))
  })
})
