import { describe, expect, it } from 'vitest'
import { HEALTH_LOOK } from '../../../src/utils/plant/health'

describe('HEALTH_LOOK', () => {
  it('writes struggling in the AA-safe coral and thirsty in the deep sunshine', () => {
    expect(HEALTH_LOOK.struggling).toEqual({ label: 'Struggling', textClass: 'text-coral-deep' })
    expect(HEALTH_LOOK.thirsty.textClass).toBe('text-sunshine-deep')
  })
})
