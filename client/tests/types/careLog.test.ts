import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { careLogSchema } from '../../src/types/careLog'
import careLogsFixture from '../fixtures/api/care-logs-index.json'

describe('careLogSchema', () => {
  it('parses a real care-log index', () => {
    expect(z.array(careLogSchema).safeParse(careLogsFixture).success).toBe(true)
  })

  it('rejects a care type outside CareLog::CARE_TYPES', () => {
    const broken = { ...careLogsFixture[0], care_type: 'repotting' }
    expect(careLogSchema.safeParse(broken).success).toBe(false)
  })

  it('keeps the narration apart from the notes', () => {
    const narrated = { ...careLogsFixture[0], notes: 'Extra water', narration: 'Unmoved.' }
    expect(careLogSchema.parse(narrated)).toMatchObject({ notes: 'Extra water', narration: 'Unmoved.' })
  })

  it('reads a rain watering, its millimetres as a number', () => {
    const rain = { ...careLogsFixture[0], source: 'rain', rainfall_mm: 6.8 }
    expect(careLogSchema.parse(rain)).toMatchObject({ source: 'rain', rainfall_mm: 6.8 })
    expect(careLogSchema.safeParse({ ...rain, rainfall_mm: '6.8' }).success).toBe(false)
  })

  it('rejects a source outside CareLog#source', () => {
    expect(careLogSchema.safeParse({ ...careLogsFixture[0], source: 'sprinkler' }).success).toBe(false)
  })

  it('rejects a log with no performed_at, which the journal orders by', () => {
    const { performed_at: _performedAt, ...withoutPerformedAt } = careLogsFixture[0]
    expect(careLogSchema.safeParse(withoutPerformedAt).success).toBe(false)
  })
})
