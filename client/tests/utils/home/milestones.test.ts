import { describe, expect, it } from 'vitest'
import type { Achievement } from '../../../src/types/achievement'
import { MILESTONES_SHOWN, milestoneNote, pickedMilestone } from '../../../src/utils/home/milestones'

function milestone(id: number, overrides: Partial<Achievement> = {}): Achievement {
  return {
    id,
    kind: 'first_plant',
    label: `Milestone ${id}`,
    emoji: '🌱',
    earned_at: '2026-12-20T10:00:00Z',
    seen_at: null,
    metadata: {},
    plant_id: null,
    ...overrides,
  }
}

const MONTY = milestone(7, { kind: 'plant_anniversary', metadata: { plant_nickname: 'Monty' }, plant_id: 3 })

describe('pickedMilestone', () => {
  const earned = Array.from({ length: 14 }, (_, index) => milestone(100 - index))

  it('is the newest until one is chosen', () => {
    expect(pickedMilestone(earned, null)?.id).toBe(100)
  })

  it('is the chosen one while it is on the card', () => {
    expect(pickedMilestone(earned, 95)?.id).toBe(95)
  })

  it('falls back to the newest for a choice no longer shown', () => {
    expect(pickedMilestone(earned, earned[MILESTONES_SHOWN].id)?.id).toBe(100)
    expect(pickedMilestone(earned, 1)?.id).toBe(100)
  })

  it('is nothing when nothing is earned', () => {
    expect(pickedMilestone([], null)).toBeNull()
  })
})

describe('milestoneNote', () => {
  it('names the plant, or the whole house, on the Simple view', () => {
    expect(milestoneNote(MONTY)).toBe('Monty')
    expect(milestoneNote(milestone(1))).toBe('for the whole house')
  })

  it('points at the gold dot on the house when the plant is drawn', () => {
    expect(milestoneNote(MONTY, new Map([[3, 'Monty']]))).toBe("look for the gold dot on Monty's pot")
  })

  it('says nothing of a plant that is not drawn, or not there at all', () => {
    expect(milestoneNote(MONTY, new Map([[4, 'Fern']]))).toBeNull()
    expect(milestoneNote(MONTY, new Map())).toBeNull()
  })

  it('keeps the whole house on the house for a medal about no plant', () => {
    expect(milestoneNote(milestone(1), new Map([[3, 'Monty']]))).toBe('for the whole house')
  })
})
