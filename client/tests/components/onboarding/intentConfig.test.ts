import { describe, expect, it } from 'vitest'
import { resumeStep, visibleSteps } from '../../../src/components/onboarding/intentConfig'

describe('visibleSteps', () => {
  it('numbers every step for an intent that skips none', () => {
    expect(visibleSteps('forgetful')).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(visibleSteps(null)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('leaves out the steps the intent skips', () => {
    expect(visibleSteps('sick_plant')).toEqual([1, 2, 3, 6, 7])
    expect(visibleSteps('browsing')).toEqual([1, 2, 3, 4, 6, 7])
  })
})

describe('resumeStep', () => {
  it('returns the step reached', () => {
    expect(resumeStep(0, null)).toBe(0)
    expect(resumeStep(3, 'forgetful')).toBe(3)
  })

  it('moves past a step the intent skips', () => {
    expect(resumeStep(4, 'sick_plant')).toBe(6)
    expect(resumeStep(5, 'browsing')).toBe(6)
  })

  it('keeps an out-of-range value inside the wizard', () => {
    expect(resumeStep(-1, null)).toBe(0)
    expect(resumeStep(42, 'forgetful')).toBe(7)
  })
})
