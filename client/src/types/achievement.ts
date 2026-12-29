import { z } from 'zod'

// metadata is free-form jsonb: AchievementCatalogue#metadata_for varies per kind.
// plant_id is the plant a milestone was earned for; null for kinds about no plant.
export const achievementSchema = z.object({
  id: z.number(),
  kind: z.string(),
  label: z.string(),
  emoji: z.string(),
  earned_at: z.string(),
  seen_at: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  plant_id: z.number().nullable(),
})

export type Achievement = z.infer<typeof achievementSchema>

// Achievements::UnseenController#show — the splash queue.
export const achievementsResponseSchema = z.object({
  achievements: z.array(achievementSchema),
})

export type AchievementsResponse = z.infer<typeof achievementsResponseSchema>

// AchievementsController#update — mark-seen response.
export const achievementResponseSchema = z.object({
  achievement: achievementSchema,
})

export type AchievementResponse = z.infer<typeof achievementResponseSchema>
