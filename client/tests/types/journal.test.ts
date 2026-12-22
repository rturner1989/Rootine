import { describe, expect, it } from 'vitest'
import { journalCalendarResponseSchema, journalEntrySchema, journalIndexResponseSchema } from '../../src/types/journal'
import journalCalendarFixture from '../fixtures/api/journal-calendar.json'
import journalIndexFixture from '../fixtures/api/journal-index.json'
import { noteEntry, ONE_OF_EACH_NEW_KIND, plantEntry, rainEntry, waterEntry } from '../helpers/journal'

// journal-index.json is a real first page (30 entries, the default limit)
// with a non-null next_cursor — more entries exist for this user, so the
// pagination branch that actually matters is exercised, not just the
// empty/last-page case.
describe('journalIndexResponseSchema', () => {
  it('parses a real first page with a non-null next_cursor', () => {
    expect(journalIndexFixture.next_cursor).not.toBeNull()
    expect(journalIndexResponseSchema.safeParse(journalIndexFixture).success).toBe(true)
  })

  it('keeps the narration on a care row', () => {
    const wateredIndex = journalIndexFixture.entries.findIndex((entry) => entry.kind === 'water')
    const entries = journalIndexFixture.entries.map((entry, index) =>
      index === wateredIndex ? { ...entry, narration: 'Unmoved.' } : entry,
    )
    const parsed = journalIndexResponseSchema.parse({ ...journalIndexFixture, entries })
    expect(parsed.entries[wateredIndex]).toMatchObject({ kind: 'water', narration: 'Unmoved.' })
  })

  it('accepts every written kind and a rainy day', () => {
    const parsed = journalIndexResponseSchema.parse({ ...journalIndexFixture, entries: ONE_OF_EACH_NEW_KIND })
    expect(parsed.entries).toEqual(ONE_OF_EACH_NEW_KIND)
  })

  it.each([
    ['water', waterEntry('water-1')],
    ['feed', { ...waterEntry('feed-1'), kind: 'feed' }],
    ['photo', { kind: 'photo', id: 'photo-1', occurred_at: '2026-12-14T09:00:00Z', caption: null, image_url: null }],
    ['acquisition', { kind: 'acquisition', id: 'acquisition-1', occurred_at: '2026-12-14T09:00:00Z' }],
    ['measurement', plantEntry('measurement', { height_cm: 42.5 })],
    ['problem', plantEntry('problem')],
    ['repotted', plantEntry('repotted')],
    ['cutting', plantEntry('cutting')],
    ['pruned', plantEntry('pruned')],
    ['treated', plantEntry('treated')],
  ])('needs a plant on every %s entry', (_kind, entry) => {
    const withPlant = { ...entry, plant: { id: 1, nickname: 'Monty', species: null } }
    expect(journalEntrySchema.safeParse(withPlant).success).toBe(true)
    expect(journalEntrySchema.safeParse({ ...entry, plant: null }).success).toBe(false)
  })

  it('accepts a note about the whole house, which has no plant', () => {
    expect(journalEntrySchema.safeParse(noteEntry({ plant: null })).success).toBe(true)
  })

  it('rejects a rainy day whose millimetres arrive as a string', () => {
    const entries = [{ ...rainEntry(['Olive']), rainfall_mm: '6.8' }]
    expect(journalIndexResponseSchema.safeParse({ ...journalIndexFixture, entries }).success).toBe(false)
  })

  it('rejects a summary that leaves out the count of a kind', () => {
    const { rain: _rain, ...withoutRain } = journalIndexFixture.summary.kind_counts
    const summary = { ...journalIndexFixture.summary, kind_counts: withoutRain }
    expect(journalIndexResponseSchema.safeParse({ ...journalIndexFixture, summary }).success).toBe(false)
  })

  it('rejects when summary is missing — JournalController#index always ships it alongside entries', () => {
    const { summary: _summary, ...withoutSummary } = journalIndexFixture
    expect(journalIndexResponseSchema.safeParse(withoutSummary).success).toBe(false)
  })
})

// journal-calendar.json is a real window chosen so both `scheduled` states
// (overdue with a populated overdue_since, and scheduled with a null one)
// appear — not just the trivial empty-scheduled case.
describe('journalCalendarResponseSchema', () => {
  it('parses a real window with both scheduled and overdue entries', () => {
    const states = new Set(journalCalendarFixture.scheduled.map((entry) => entry.state))
    expect(states.has('scheduled')).toBe(true)
    expect(states.has('overdue')).toBe(true)
    expect(journalCalendarResponseSchema.safeParse(journalCalendarFixture).success).toBe(true)
  })

  it('accepts events of the new kinds', () => {
    const events = ONE_OF_EACH_NEW_KIND.map(({ kind, occurred_at }) => ({ kind, occurred_at }))
    expect(journalCalendarResponseSchema.parse({ ...journalCalendarFixture, events }).events).toEqual(events)
  })

  it('rejects a scheduled entry missing plant_id — CareSchedule#entry always sets it', () => {
    const broken = {
      ...journalCalendarFixture,
      scheduled: journalCalendarFixture.scheduled.map(({ plant_id: _plantId, ...kwargs }) => kwargs),
    }
    expect(journalCalendarResponseSchema.safeParse(broken).success).toBe(false)
  })
})
