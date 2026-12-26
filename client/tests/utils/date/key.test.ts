import { describe, expect, it } from 'vitest'
import { isoDateKey } from '../../../src/utils/date/key'

describe('isoDateKey', () => {
  it('keys by the local calendar day, padded', () => {
    expect(isoDateKey(new Date(2026, 0, 5, 9, 30))).toBe('2026-01-05')
  })

  it('keeps an 11pm event on the day it happened', () => {
    expect(isoDateKey(new Date(2026, 11, 31, 23, 15))).toBe('2026-12-31')
  })
})
