import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Plant } from '../../../src/types/plant'

const { plants } = vi.hoisted(() => ({ plants: { current: [] as Plant[] } }))

vi.mock('../../../src/hooks/usePlants', () => ({
  usePlants: () => ({ data: plants.current }),
  useCreatePlant: () => ({ mutateAsync: vi.fn() }),
  useDeletePlant: () => ({ mutate: vi.fn() }),
}))

vi.mock('../../../src/context/ToastContext', () => ({
  useToast: () => ({ error: vi.fn(), success: vi.fn() }),
}))

vi.mock('../../../src/components/plants/SpeciesPicker', () => ({ default: () => null }))
vi.mock('../../../src/components/onboarding/plants/PlantFormDialog', () => ({ default: () => null }))

import Step3Plants from '../../../src/components/onboarding/Step3Plants'

function buildPlant(id: number, nickname: string): Plant {
  return { id, nickname, species: { common_name: 'Monstera' }, space: { id: 1, name: 'Kitchen' } } as Plant
}

describe('Step3Plants', () => {
  it('counts one added plant in the singular', () => {
    plants.current = [buildPlant(1, 'Fern')]
    render(<Step3Plants onBack={vi.fn()} onComplete={vi.fn()} />)

    expect(screen.getByRole('list', { name: '1 plant added' })).toBeInTheDocument()
  })

  it('counts several added plants in the plural', () => {
    plants.current = [buildPlant(1, 'Fern'), buildPlant(2, 'Ivy')]
    render(<Step3Plants onBack={vi.fn()} onComplete={vi.fn()} />)

    expect(screen.getByRole('list', { name: '2 plants added' })).toBeInTheDocument()
  })
})
