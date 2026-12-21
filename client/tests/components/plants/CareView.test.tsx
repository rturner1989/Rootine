import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import CareView from '../../../src/components/plants/CareView'
import type { CareLog } from '../../../src/types/careLog'
import type { Plant } from '../../../src/types/plant'

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

// The history panel reads only the id; the panels beside it cope with a plant
// that has no species or space.
const PLANT = { id: 7, nickname: 'Olive' } as unknown as Plant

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
