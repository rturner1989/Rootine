import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useDoneChips } from '../../src/hooks/useDoneChips'
import type { Plant } from '../../src/types/plant'
import { plantRecord } from '../helpers/records'

const monty = plantRecord({ id: 1, nickname: 'Monty', care_due: ['water'], days_until_water: 0 })
const fern = plantRecord({ id: 2, nickname: 'Fern', care_due: ['water'], days_until_water: 0 })
const watered = (plant: Plant): Plant => ({
  ...plant,
  care_due: [],
  days_until_water: 7,
  last_watered_at: '2026-12-23T09:00:00Z',
})

describe('useDoneChips', () => {
  it('holds each finished chip until it is forgotten, whatever arrives meanwhile', () => {
    const { result, rerender } = renderHook(({ plants }) => useDoneChips(plants), {
      initialProps: { plants: [monty, fern] },
    })
    expect(result.current.doneChips).toEqual([])

    rerender({ plants: [watered(monty), fern] })
    rerender({ plants: [watered(monty), watered(fern)] })
    expect(result.current.doneChips.map(({ chip }) => chip.plant.nickname)).toEqual(['Monty', 'Fern'])

    act(() => result.current.forget(result.current.doneChips[0]))
    expect(result.current.doneChips.map(({ chip }) => chip.plant.nickname)).toEqual(['Fern'])
  })
})
