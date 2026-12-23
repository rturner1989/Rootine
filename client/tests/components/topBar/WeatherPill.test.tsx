import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import { queryKeys } from '../../../src/api/queryKeys'
import WeatherPill from '../../../src/components/topBar/WeatherPill'
import { ServerError } from '../../../src/errors/ServerError'
import weather from '../../fixtures/api/weather.json'

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

const saved = { ...weather, location_label: 'London', location_is_default: false }

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <WeatherPill />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { client, ...view }
}

describe('WeatherPill', () => {
  beforeEach(() => {
    vi.mocked(request).mockReset()
  })

  it('tells the temperature, the sky and the place, and is not a control', async () => {
    vi.mocked(request).mockResolvedValue(saved)
    setup()

    expect(await screen.findByText('Weather: 18°, Overcast, London')).toBeInTheDocument()
    expect(screen.getByText('Overcast · London')).toHaveClass('truncate')
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('asks for a location when none is saved', async () => {
    vi.mocked(request).mockResolvedValue({ ...saved, location_is_default: true })
    setup()

    expect(await screen.findByRole('link', { name: 'Add your location' })).toHaveAttribute('href', '/me')
    expect(screen.queryByText(/18°/)).not.toBeInTheDocument()
  })

  it('leaves out a missing temperature', async () => {
    vi.mocked(request).mockResolvedValue({ ...saved, today: { ...saved.today, temperature: null } })
    setup()
    expect(await screen.findByText('Weather: Overcast, London')).toBeInTheDocument()
    expect(screen.queryByText(/°/)).not.toBeInTheDocument()
  })

  it('still draws a sky it has no glyph for', async () => {
    vi.mocked(request).mockResolvedValue({ ...saved, today: { ...saved.today, icon_name: 'question' } })
    const { container } = setup()
    await screen.findByText(/^Weather/)
    expect(container.querySelector('svg')).toHaveAttribute('data-icon', 'cloud')
  })

  it('shows nothing while the weather loads, or once it has failed', async () => {
    let fail = (_error: Error) => {}
    vi.mocked(request).mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = reject
      }),
    )
    const { client, container } = setup()
    expect(container).toBeEmptyDOMElement()

    fail(new ServerError(undefined, 502))
    await waitFor(() => expect(client.getQueryState(queryKeys.weather)?.status).toBe('error'))
    expect(container).toBeEmptyDOMElement()
  })
})
