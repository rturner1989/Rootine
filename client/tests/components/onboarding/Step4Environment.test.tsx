import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Plant } from '../../../src/types/plant'
import type { Space } from '../../../src/types/space'

const { plants } = vi.hoisted(() => ({ plants: { current: [] as Plant[] } }))

const kitchen: Space = {
  id: 1,
  name: 'Kitchen',
  icon: 'kitchen',
  category: 'indoor',
  light_level: 'medium',
  temperature_level: 'average',
  humidity_level: 'average',
  open_to_rain: true,
  archived_at: null,
  plants_count: 0,
  created_at: '2026-12-01T00:00:00Z',
}

vi.mock('../../../src/hooks/useSpaces', () => ({
  useSpaces: () => ({ data: [kitchen] }),
  useUpdateSpace: () => ({ mutateAsync: vi.fn() }),
}))

vi.mock('../../../src/hooks/usePlants', () => ({
  usePlants: () => ({ data: plants.current }),
}))

vi.mock('../../../src/context/ToastContext', () => ({
  useToast: () => ({ error: vi.fn(), success: vi.fn() }),
}))

import Step4Environment from '../../../src/components/onboarding/Step4Environment'

function buildPlant(id: number, nickname: string): Plant {
  return { id, nickname, space: { id: kitchen.id } } as Plant
}

describe('Step4Environment', () => {
  it('counts one plant in a space in the singular', () => {
    plants.current = [buildPlant(1, 'Fern')]
    render(<Step4Environment onBack={vi.fn()} onContinue={vi.fn()} />)

    expect(screen.getByText('1 plant · Fern')).toBeInTheDocument()
  })

  it('counts several plants in a space in the plural', () => {
    plants.current = [buildPlant(1, 'Fern'), buildPlant(2, 'Ivy')]
    render(<Step4Environment onBack={vi.fn()} onContinue={vi.fn()} />)

    expect(screen.getByText('2 plants · Fern, Ivy')).toBeInTheDocument()
  })
})
