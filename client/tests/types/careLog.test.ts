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

  it('rejects a log with no performed_at, which the journal orders by', () => {
    const { performed_at: _performedAt, ...withoutPerformedAt } = careLogsFixture[0]
    expect(careLogSchema.safeParse(withoutPerformedAt).success).toBe(false)
  })
})
