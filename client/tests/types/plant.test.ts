import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { plantSchema } from '../../src/types/plant'
import plantsFixture from '../fixtures/api/plants-index.json'

// Plant#as_json for one plant with a species and one without, the custom
// plant shape where every schedule field is null and both statuses unknown.
describe('plantSchema', () => {
  it('parses a real plants index, with and without a species', () => {
    expect(plantsFixture.some((plant) => plant.species === null)).toBe(true)
    expect(z.array(plantSchema).safeParse(plantsFixture).success).toBe(true)
  })

  it('rejects a water status outside Plant#water_status', () => {
    const broken = { ...plantsFixture[0], water_status: 'thirsty' }
    expect(plantSchema.safeParse(broken).success).toBe(false)
  })

  it('rejects a health state outside Plant#health_state', () => {
    const broken = { ...plantsFixture[0], health_state: 'wilting' }
    expect(plantSchema.safeParse(broken).success).toBe(false)
  })

  it('rejects a care_due kind that cannot be scheduled', () => {
    const broken = { ...plantsFixture[0], care_due: ['photo'] }
    expect(plantSchema.safeParse(broken).success).toBe(false)
  })

  it('rejects a plant that does not say whether it is left to the rain', () => {
    const { left_to_rain: _leftToRain, ...withoutTheHold } = plantsFixture[0]
    expect(plantSchema.safeParse(withoutTheHold).success).toBe(false)
  })

  it('rejects a plant missing its space, which the House groups by', () => {
    const { space: _space, ...withoutSpace } = plantsFixture[0]
    expect(plantSchema.safeParse(withoutSpace).success).toBe(false)
  })
})
