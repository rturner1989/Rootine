import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import CareView from '../../../src/components/plants/CareView'
import type { CareLog } from '../../../src/types/careLog'
import { plantSchema } from '../../../src/types/plant'
import plantsFixture from '../../fixtures/api/plants-index.json'

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

// No species and no watering interval, so the schedule panel draws no 💧 of its
// own and the only one on the page is the history's.
const PLANT = plantSchema.parse({ ...plantsFixture[0], species: null, calculated_watering_days: null })

const USER_WATERING: CareLog = {
  id: 1,
  care_type: 'watering',
  performed_at: '2026-12-01T09:00:00.000Z',
  notes: null,
  narration: null,
  source: 'user',
  rainfall_mm: null,
  created_at: '2026-12-01T09:00:00.000Z',
}

it('names the rain for its waterings and leaves a person’s own as they were', async () => {
  vi.mocked(request).mockResolvedValue([{ ...USER_WATERING, id: 2, source: 'rain', rainfall_mm: 6.8 }, USER_WATERING])
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <CareView plant={PLANT} />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  expect(await screen.findByText('Watered by rain · 6.8 mm')).toBeInTheDocument()
  expect(screen.getByText('🌧️')).toBeInTheDocument()
  expect(screen.getByText('Watered')).toBeInTheDocument()
  expect(screen.getByText('💧')).toBeInTheDocument()
})

it('labels each room setting against the species’ ideal with a tag Badge', async () => {
  vi.mocked(request).mockResolvedValue([])
  const plant = plantSchema.parse(plantsFixture[0])
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <CareView plant={plant} />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  // The fixture's Aloe wants bright, average and dry; its room is medium, average and average.
  const match = await screen.findByText('✓ Match')
  expect(match).toHaveClass('uppercase', 'tracking-wider', 'bg-mint', 'text-emerald')
  const offs = screen.getAllByText('⚠ Off')
  expect(offs).toHaveLength(2)
  for (const off of offs) expect(off).toHaveClass('bg-coral/15', 'text-coral-deep')
})
