import { describe, expect, it } from 'vitest'
import { narratorLine, RAIN_LINE, reactionLine } from '../../src/personality/narrator'
import type { CareType } from '../../src/types/careLog'
import type { HealthState } from '../../src/types/plant'
import type { Personality } from '../../src/types/species'
import { plantRecord, speciesRecord } from '../helpers/records'

const NATURES: Personality[] = ['dramatic', 'prickly', 'chill', 'needy', 'stoic']
const STATES: HealthState[] = ['thriving', 'watchful', 'thirsty', 'struggling', 'recovering']
const CARE_TYPES: CareType[] = ['watering', 'feeding']

// The care_logs narration column holds 255 characters.
const NARRATION_LIMIT = 255

function plantOf(personality: Personality, healthState: HealthState = 'thriving') {
  return plantRecord({ health_state: healthState, species: speciesRecord({ personality }) })
}

describe('narratorLine', () => {
  it.each(
    NATURES.flatMap((nature) => STATES.map((state) => [nature, state] as const)),
  )('has a line for a %s plant that is %s', (nature, state) => {
    const line = narratorLine(plantOf(nature, state))

    expect(line.length).toBeGreaterThan(0)
    expect(line.length).toBeLessThanOrEqual(NARRATION_LIMIT)
  })

  it('says something different for each state of one nature', () => {
    const lines = STATES.map((state) => narratorLine(plantOf('dramatic', state)))

    expect(new Set(lines).size).toBe(STATES.length)
  })

  it('speaks of a plant with no species as chill', () => {
    const plant = plantRecord({ species: null, health_state: 'thirsty' })

    expect(narratorLine(plant)).toBe(narratorLine(plantOf('chill', 'thirsty')))
  })

  it('reads the rain line for a plant left to the rain, whatever its nature', () => {
    expect(RAIN_LINE.length).toBeGreaterThan(0)
    expect(RAIN_LINE.length).toBeLessThanOrEqual(NARRATION_LIMIT)
    expect(narratorLine(plantRecord({ ...plantOf('prickly', 'thirsty'), left_to_rain: true }))).toBe(RAIN_LINE)
  })
})

describe('reactionLine', () => {
  it.each(
    NATURES.flatMap((nature) => CARE_TYPES.map((careType) => [nature, careType] as const)),
  )('has a reaction for a %s plant after %s', (nature, careType) => {
    const line = reactionLine(plantOf(nature), careType)

    expect(line.length).toBeGreaterThan(0)
    expect(line.length).toBeLessThanOrEqual(NARRATION_LIMIT)
  })

  it('reacts differently to watering and feeding', () => {
    const plant = plantOf('needy')

    expect(reactionLine(plant, 'watering')).not.toBe(reactionLine(plant, 'feeding'))
  })

  it('reacts as chill for a plant with no species', () => {
    const plant = plantRecord({ species: null })

    expect(reactionLine(plant, 'feeding')).toBe(reactionLine(plantOf('chill'), 'feeding'))
  })
})
