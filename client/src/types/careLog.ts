import { z } from 'zod'

export const careTypeSchema = z.enum(['watering', 'feeding'])
export type CareType = z.infer<typeof careTypeSchema>

// CareLog#source
export const careSourceSchema = z.enum(['user', 'rain'])

export const careLogSchema = z.object({
  id: z.number(),
  care_type: careTypeSchema,
  performed_at: z.string(),
  notes: z.string().nullable(),
  narration: z.string().nullable(),
  source: careSourceSchema,
  rainfall_mm: z.number().nullable(),
  created_at: z.string(),
})

export type CareLog = z.infer<typeof careLogSchema>
