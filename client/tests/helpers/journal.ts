import type { JournalCalendarSummary, JournalEntry, RainJournalEntry } from '../../src/types/journal'

export const EMPTY_KIND_COUNTS: JournalCalendarSummary['kind_counts'] = {
  water: 0,
  feed: 0,
  photo: 0,
  achievement: 0,
  acquisition: 0,
  note: 0,
  measurement: 0,
  problem: 0,
  repotted: 0,
  cutting: 0,
  pruned: 0,
  treated: 0,
  rain: 0,
}

const MONTY = { id: 1, nickname: 'Monty', species: null }

type WaterJournalEntry = Extract<JournalEntry, { kind: 'water' }>

export function waterEntry(id: string, occurredAt = '2026-12-14T09:00:00Z'): WaterJournalEntry {
  return { kind: 'water', id, occurred_at: occurredAt, plant: MONTY, notes: null, narration: null }
}

type NoteJournalEntry = Extract<JournalEntry, { kind: 'note' }>
type PlantJournalEntry = Exclude<Extract<JournalEntry, { entry_id: number }>, NoteJournalEntry>

const WRITTEN_FIELDS = {
  entry_id: 58,
  occurred_at: '2026-12-21T10:00:00.000Z',
  plant: MONTY,
  body: null,
  height_cm: null,
  new_leaves: null,
  image_url: null,
  photo_id: null,
}

export function noteEntry(overrides: Partial<NoteJournalEntry> = {}): NoteJournalEntry {
  return { kind: 'note', id: 'entry-note', ...WRITTEN_FIELDS, ...overrides }
}

export function plantEntry(
  kind: PlantJournalEntry['kind'],
  overrides: Partial<PlantJournalEntry> = {},
): PlantJournalEntry {
  return { kind, id: `entry-${kind}`, ...WRITTEN_FIELDS, ...overrides }
}

export function rainEntry(nicknames: string[], overrides: Partial<RainJournalEntry> = {}): RainJournalEntry {
  return {
    kind: 'rain',
    id: 'rain-31',
    rain_day_id: 31,
    occurred_at: '2026-12-10T12:00:00.000Z',
    plant: null,
    plants: nicknames.map((nickname, index) => ({ id: index + 1, nickname, species: null })),
    rainfall_mm: 6.8,
    ...overrides,
  }
}

export const ONE_OF_EACH_NEW_KIND: JournalEntry[] = [
  noteEntry(),
  plantEntry('measurement', { height_cm: 42.5 }),
  plantEntry('problem'),
  plantEntry('repotted'),
  plantEntry('cutting'),
  plantEntry('pruned'),
  plantEntry('treated'),
  rainEntry(['Olive']),
]
