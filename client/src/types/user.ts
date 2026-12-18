import { z } from 'zod'

// User::USER_INTENT_LABELS.keys — Rails enum, validate: { allow_nil: true }.
// nil means "hasn't picked yet"; confirmed nullable against real data.
export const onboardingIntentSchema = z.enum(['forgetful', 'just_starting', 'sick_plant', 'browsing'])
export type OnboardingIntent = z.infer<typeof onboardingIntentSchema>

export const userStatsSchema = z.object({
  care_streak_days: z.number(),
  login_streak_days: z.number(),
  plants_count: z.number(),
  care_logs_count: z.number(),
  vitality_percent: z.number(),
})

export type UserStats = z.infer<typeof userStatsSchema>

// Field notes:
//   timezone              nullable column (default "UTC", no NOT NULL constraint)
//   latitude / longitude  numbers: the model calls &.to_f on the decimals (not
//                         the BigDecimal-as-string case Species#as_json hits)
//   location_label /      User#weather_location resolves both, so the client
//   location_is_default   never compares against server copy
//   stats                 opt-in: as_json only walks #stats when options[:stats]
export const userSchema = z.object({
  id: z.number(),
  email: z.string(),
  name: z.string(),
  timezone: z.string().nullable(),
  onboarded: z.boolean(),
  onboarding_intent: onboardingIntentSchema.nullable(),
  onboarding_step_reached: z.number(),
  avatar_url: z.string().nullable(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  location_label: z.string(),
  location_is_default: z.boolean(),
  notify_care_reminders: z.boolean(),
  notify_achievements: z.boolean(),
  joined_on: z.string(),
  stats: userStatsSchema.optional(),
})

export type User = z.infer<typeof userSchema>

// Profile::PasswordsController#update — no cached record to patch, just a
// confirmation string.
export const passwordUpdateResponseSchema = z.object({
  message: z.string(),
})

export type PasswordUpdateResponse = z.infer<typeof passwordUpdateResponseSchema>
