import { describe, expect, it } from 'vitest'
import { userSchema } from '../../src/types/user'
import profileFixture from '../fixtures/api/profile.json'

// GET /api/v1/profile renders User#as_json(stats: true).
describe('userSchema', () => {
  it('parses a real profile with stats', () => {
    expect(userSchema.safeParse(profileFixture).success).toBe(true)
  })

  it('rejects a user without stats, which every endpoint that renders one asks for', () => {
    const { stats: _stats, ...withoutStats } = profileFixture
    expect(userSchema.safeParse(withoutStats).success).toBe(false)
  })

  it('parses a user who has not picked an onboarding intent', () => {
    expect(userSchema.safeParse({ ...profileFixture, onboarding_intent: null }).success).toBe(true)
  })

  it('rejects an intent outside User::USER_INTENT_LABELS', () => {
    expect(userSchema.safeParse({ ...profileFixture, onboarding_intent: 'collector' }).success).toBe(false)
  })

  it('parses a user with nothing pinned', () => {
    expect(userSchema.safeParse({ ...profileFixture, pinned_entry_kinds: [] }).success).toBe(true)
  })

  it.each([
    ['no home view', { home_view: undefined }],
    ['a null home view', { home_view: null }],
    ['a home view outside User::HOME_VIEW_LABELS', { home_view: 'garden' }],
    ['no pinned kinds', { pinned_entry_kinds: undefined }],
    ['null pinned kinds', { pinned_entry_kinds: null }],
    ['a pinned kind outside User::PINNABLE_ENTRY_KINDS', { pinned_entry_kinds: ['repotted', 'note'] }],
  ])('rejects a user with %s', (_case, fields) => {
    expect(userSchema.safeParse({ ...profileFixture, ...fields }).success).toBe(false)
  })

  it('rejects stats missing the care streak Me shows', () => {
    const { care_streak_days: _careStreakDays, ...statsWithoutCareStreak } = profileFixture.stats
    expect(userSchema.safeParse({ ...profileFixture, stats: statsWithoutCareStreak }).success).toBe(false)
  })
})
