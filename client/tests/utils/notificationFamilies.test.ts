import { describe, expect, it } from 'vitest'
import { NOTIFICATION_FAMILIES } from '../../src/utils/notificationFamilies'

describe('NOTIFICATION_FAMILIES', () => {
  it('puts each notification kind in exactly one family', () => {
    const kinds = Object.values(NOTIFICATION_FAMILIES).flatMap((family) => family.kinds)
    expect(new Set(kinds).size).toBe(kinds.length)
    expect(kinds.sort()).toEqual(['achievement', 'care_due_feed', 'care_due_water', 'rain_day'])
  })
})
