import { describe, expect, it } from 'vitest'
import { achievementsResponseSchema } from '../../src/types/achievement'
import achievementsUnseenFixture from '../fixtures/api/achievements-unseen.json'

// A real, populated response from a seeded user chosen because they have an
// unseen splash-surface achievement (most seeded users don't).
describe('achievementsResponseSchema', () => {
  it('parses a real, populated unseen-splash queue', () => {
    expect(achievementsUnseenFixture.achievements.length).toBeGreaterThan(0)
    expect(achievementsResponseSchema.safeParse(achievementsUnseenFixture).success).toBe(true)
  })

  it('rejects an achievement missing emoji — Achievement#as_json always sets it', () => {
    const broken = {
      achievements: achievementsUnseenFixture.achievements.map(({ emoji: _emoji, ...kwargs }) => kwargs),
    }
    expect(achievementsResponseSchema.safeParse(broken).success).toBe(false)
  })
})
