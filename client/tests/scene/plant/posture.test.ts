import { describe, expect, it } from 'vitest'
import { postureFor } from '../../../src/scene/plant/posture'
import { healthStateSchema } from '../../../src/types/plant'
import { personalitySchema } from '../../../src/types/species'

const natures = personalitySchema.options
const unwell = healthStateSchema.options.filter((state) => state !== 'thriving')

describe('postureFor', () => {
  it('scales each state by its nature', () => {
    expect(postureFor('thirsty', 'needy').droop).toBeCloseTo(0.55)
    expect(postureFor('thirsty', 'chill').droop).toBeCloseTo(0.385)
    expect(postureFor('thirsty', 'prickly').droop).toBeCloseTo(0.165)
    expect(postureFor('watchful', 'dramatic').droop).toBeCloseTo(0.27)
    expect(postureFor('watchful', 'stoic').droop).toBeCloseTo(0.03)
  })

  it('stops a droop at the full collapse', () => {
    expect(postureFor('struggling', 'dramatic').droop).toBe(1)
  })

  it('draws thriving the same for every nature', () => {
    const thriving = natures.map((nature) => postureFor('thriving', nature))

    for (const posture of thriving) {
      expect(posture).toEqual({ droop: 0, dryLeaves: 0, hasShoot: false, lean: 0, hasFallenLeaf: false })
    }
  })

  it('shows dry leaves and the new shoot in full for every nature, but yellows a stoic a state early', () => {
    for (const state of unwell) {
      const looks = natures
        .filter((nature) => !(nature === 'stoic' && state === 'thirsty'))
        .map((nature) => {
          const { dryLeaves, hasShoot } = postureFor(state, nature)
          return { dryLeaves, hasShoot }
        })
      expect(new Set(looks.map((look) => JSON.stringify(look))).size).toBe(1)
    }
    expect(postureFor('thirsty', 'stoic').dryLeaves).toBe(1)
    expect(postureFor('thirsty', 'needy').dryLeaves).toBe(0)
    expect(postureFor('struggling', 'stoic').dryLeaves).toBe(2)
    expect(postureFor('recovering', 'prickly').hasShoot).toBe(true)
  })

  it('leans a needy plant, and drops a piece from a dramatic one only when thirsty or struggling', () => {
    expect(postureFor('watchful', 'needy').lean).toBeGreaterThan(0)
    expect(postureFor('watchful', 'chill').lean).toBe(0)
    expect(unwell.filter((state) => postureFor(state, 'dramatic').hasFallenLeaf)).toEqual(['thirsty', 'struggling'])
    expect(postureFor('struggling', 'needy').hasFallenLeaf).toBe(false)
  })
})
