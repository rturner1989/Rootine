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

type WrittenJournalEntry = Extract<JournalEntry, { entry_id: number }>

export function writtenEntry(
  kind: WrittenJournalEntry['kind'],
  overrides: Partial<WrittenJournalEntry> = {},
): WrittenJournalEntry {
  return {
    kind,
    id: `entry-${kind}`,
    entry_id: 58,
    occurred_at: '2026-12-21T10:00:00.000Z',
    plant: { id: 1, nickname: 'Monty', species: null },
    body: null,
    height_cm: null,
    new_leaves: null,
    image_url: null,
    photo_id: null,
    ...overrides,
  }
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
  writtenEntry('note'),
  writtenEntry('measurement', { height_cm: 42.5 }),
  writtenEntry('problem'),
  writtenEntry('repotted'),
  writtenEntry('cutting'),
  writtenEntry('pruned'),
  writtenEntry('treated'),
  rainEntry(['Olive']),
]
