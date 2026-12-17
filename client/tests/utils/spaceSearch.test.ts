import { describe, expect, it } from 'vitest'
import type { Plant } from '../../src/types/plant'
import type { Space } from '../../src/types/space'
import { spaceMatchesQuery } from '../../src/utils/spaceSearch'

const kitchen = { id: 1, name: 'Kitchen' } as Space
const lounge = { id: 2, name: 'Lounge' } as Space
// Only the fields the matcher reads; the full Plant shape adds nothing here.
const plants = [
  { id: 10, nickname: 'Spike', space: { id: 1 }, species: { common_name: 'Snake Plant' } },
  { id: 11, nickname: 'Monty', space: { id: 2 }, species: null },
] as unknown as Plant[]

describe('spaceMatchesQuery', () => {
  it('matches everything for an empty or blank query', () => {
    expect(spaceMatchesQuery(kitchen, plants, '')).toBe(true)
    expect(spaceMatchesQuery(kitchen, plants, '   ')).toBe(true)
    expect(spaceMatchesQuery(kitchen, plants, null)).toBe(true)
  })

  it("matches the space's own name, ignoring case and padding", () => {
    expect(spaceMatchesQuery(kitchen, plants, '  KITCH ')).toBe(true)
  })

  it('matches a space through a plant nickname or species in it', () => {
    expect(spaceMatchesQuery(kitchen, plants, 'spike')).toBe(true)
    expect(spaceMatchesQuery(kitchen, plants, 'snake')).toBe(true)
  })

  it("doesn't match a space through another space's plant", () => {
    expect(spaceMatchesQuery(lounge, plants, 'spike')).toBe(false)
  })

  it('copes with a plant that has no species', () => {
    expect(spaceMatchesQuery(lounge, plants, 'fern')).toBe(false)
  })
})
