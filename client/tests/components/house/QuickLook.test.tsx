import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import QuickLook from '../../../src/components/house/QuickLook'
import { narratorLine, RAIN_LINE, reactionLine } from '../../../src/personality/narrator'
import type { Plant } from '../../../src/types/plant'
import { stateLine, whereLine } from '../../../src/utils/care/status'
import { plantRecord } from '../../helpers/records'

const { toast } = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn((..._args: unknown[]) => 42), dismiss: vi.fn() },
}))

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))
vi.mock('../../../src/context/ToastContext', () => ({ useToast: () => toast }))

let careAnswer: () => Promise<unknown>

function renderQuickLook(plant: Plant) {
  vi.mocked(request).mockImplementation(async (path, _schema, options) => {
    if (options?.method === 'POST' && String(path).endsWith('/care_logs')) return careAnswer()
    if (path === '/api/v1/plants') return [plant]

    return {}
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 120_000 } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <QuickLook plant={plant} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('QuickLook', () => {
  beforeEach(() => {
    vi.mocked(request).mockReset()
    toast.success.mockClear()
    toast.error.mockClear()
    careAnswer = async () => ({})
  })

  it('shows the state, the name, where it lives and what the narrator says', () => {
    const plant = plantRecord({ health_state: 'thirsty', care_due: ['water'], days_until_water: 0 })
    renderQuickLook(plant)

    expect(screen.getByText(stateLine(plant))).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Monty' })).toBeInTheDocument()
    expect(screen.getByText(whereLine(plant))).toBeInTheDocument()
    expect(screen.getByText(narratorLine(plant))).toBeInTheDocument()
  })

  it.each([
    ['own' as const, 'Your photo'],
    ['species' as const, 'Species photo'],
  ])('captions a %s photo "%s"', (source, caption) => {
    const { container } = renderQuickLook(plantRecord({ photo: { source, url: '/photo.jpg' } }))

    expect(container.querySelector('img')).toHaveAttribute('src', '/photo.jpg')
    expect(screen.getByText(caption)).toBeInTheDocument()
  })

  it('drops the photo when it fails to load', () => {
    const { container } = renderQuickLook(plantRecord({ photo: { source: 'own', url: '/missing.jpg' } }))

    fireEvent.error(container.querySelector('img') as HTMLImageElement)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.queryByText('Your photo')).not.toBeInTheDocument()
  })

  it('shows no photo for a plant without one', () => {
    const { container } = renderQuickLook(plantRecord({ photo: null }))

    expect(container.querySelector('img')).toBeNull()
    expect(screen.queryByText(/photo$/)).not.toBeInTheDocument()
  })

  it('flags a care that is due by how late it is', () => {
    renderQuickLook(plantRecord({ care_due: ['water', 'feed'], days_until_water: -2, days_until_feed: 0 }))

    expect(screen.getByRole('button', { name: 'Water Monty, overdue' })).toHaveTextContent('overdue')
    expect(screen.getByRole('button', { name: 'Feed Monty, due today' })).toHaveTextContent('due today')
  })

  it('flags nothing when no care is due', () => {
    renderQuickLook(plantRecord())

    expect(screen.queryByText('overdue')).not.toBeInTheDocument()
    expect(screen.queryByText('due today')).not.toBeInTheDocument()
  })

  it('offers "Water anyway" for a plant left to the rain', () => {
    const plant = plantRecord({ left_to_rain: true, days_until_water: -1 })
    renderQuickLook(plant)

    expect(screen.getByRole('button', { name: 'Water anyway Monty' })).toHaveTextContent('Water anyway')
    expect(screen.getByText(RAIN_LINE)).toBeInTheDocument()
  })

  it('leaves Water done, and the narrator reacting, once the watering is logged', async () => {
    const plant = plantRecord({ care_due: ['water'], days_until_water: 0 })
    renderQuickLook(plant)

    await userEvent.click(screen.getByRole('button', { name: /^Water Monty/ }))

    const watered = await screen.findByRole('button', { name: 'Watered Monty' })
    expect(watered).toHaveTextContent('Watered')
    expect(watered).toHaveAttribute('aria-disabled', 'true')
    expect(watered).not.toHaveTextContent('due today')
    expect(screen.getByText(reactionLine(plant, 'watering'))).toBeInTheDocument()
    expect(screen.queryByText(narratorLine(plant))).not.toBeInTheDocument()

    const careLog = vi.mocked(request).mock.calls.find(([path]) => String(path).endsWith('/care_logs'))
    expect(JSON.parse(String(careLog?.[2]?.body))).toEqual({
      care_log: { care_type: 'watering', narration: reactionLine(plant, 'watering') },
    })
  })

  it('holds the other care while one saves, without calling it busy', async () => {
    careAnswer = () => new Promise(() => {})
    renderQuickLook(plantRecord({ care_due: ['water'], days_until_water: 0 }))

    await userEvent.click(screen.getByRole('button', { name: /^Water Monty/ }))

    const water = screen.getByRole('button', { name: /^Water Monty/ })
    const feed = screen.getByRole('button', { name: /^Feed Monty/ })
    await waitFor(() => expect(water).toHaveAttribute('aria-busy', 'true'))
    expect(feed).toHaveAttribute('aria-disabled', 'true')
    expect(feed).not.toHaveAttribute('aria-busy')
  })

  it('leaves the button as it was when the log fails', async () => {
    careAnswer = async () => {
      throw new Error('down')
    }
    const plant = plantRecord()
    renderQuickLook(plant)

    await userEvent.click(screen.getByRole('button', { name: /^Feed Monty/ }))

    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    const feed = screen.getByRole('button', { name: /^Feed Monty/ })
    expect(feed).not.toHaveAttribute('aria-disabled')
    expect(screen.queryByRole('button', { name: 'Fed Monty' })).not.toBeInTheDocument()
    expect(screen.getByText(narratorLine(plant))).toBeInTheDocument()
  })

  it('shows the care done once a Retry from the toast logs it', async () => {
    careAnswer = async () => {
      throw new Error('down')
    }
    const plant = plantRecord()
    renderQuickLook(plant)

    await userEvent.click(screen.getByRole('button', { name: /^Feed Monty/ }))
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    const retry = (toast.error.mock.calls[0][1] as { action?: { onClick: () => void } }).action?.onClick

    careAnswer = async () => ({})
    await act(async () => retry?.())

    expect(await screen.findByRole('button', { name: 'Fed Monty' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText(reactionLine(plant, 'feeding'))).toBeInTheDocument()
  })

  it("links to the plant's page", () => {
    renderQuickLook(plantRecord({ id: 7, nickname: 'Fern' }))

    expect(screen.getByRole('link', { name: "Open Fern's page →" })).toHaveAttribute('href', '/plants/7')
  })
})
