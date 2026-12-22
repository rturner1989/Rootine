import type { User, UserStats } from '../../src/types/user'

export function statsFixture(overrides: Partial<UserStats> = {}): UserStats {
  return {
    care_streak_days: 0,
    login_streak_days: 0,
    plants_count: 0,
    care_logs_count: 0,
    vitality_percent: 0,
    ...overrides,
  }
}

export function userFixture(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    email: 'rob@rootine.app',
    name: 'Rob',
    timezone: 'UTC',
    onboarded: true,
    onboarding_intent: null,
    onboarding_step_reached: 7,
    avatar_url: null,
    latitude: null,
    longitude: null,
    location_label: 'Greenwich (default)',
    location_is_default: true,
    notify_care_reminders: true,
    notify_achievements: true,
    joined_on: '2026-01-01',
    home_view: 'house',
    pinned_entry_kinds: [],
    stats: statsFixture(),
    ...overrides,
  }
}
