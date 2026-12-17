import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type * as ApiClientModule from '../../../src/api/client'
import { request } from '../../../src/api/client'
import WeatherWidget from '../../../src/components/today/WeatherWidget'
import { ToastProvider } from '../../../src/context/ToastContext'
import type { WeatherResponse } from '../../../src/types/weather'
import weatherFixture from '../../fixtures/api/weather.json'

vi.mock(
  '../../../src/api/client',
  (): Pick<typeof ApiClientModule, 'request'> => ({
    request: vi.fn(),
  }),
)

function renderWidget(props = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WeatherWidget {...props} />
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('WeatherWidget', () => {
  afterEach(() => vi.mocked(request).mockReset())

  it('card variant shows its header over a skeleton while the forecast loads', () => {
    vi.mocked(request).mockReturnValue(new Promise(() => {}))

    renderWidget()
    expect(screen.getByRole('heading', { name: /weather/i })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Loading weather…')
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
  })

  it('strip variant shows a skeleton while the forecast loads', () => {
    vi.mocked(request).mockReturnValue(new Promise(() => {}))

    renderWidget({ variant: 'strip' })
    expect(screen.getByRole('region', { name: 'Weather' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Loading weather…')
  })

  it('card variant shows an error state instead of the loading placeholder when the request fails', async () => {
    vi.mocked(request).mockRejectedValue(new Error('boom'))

    renderWidget()
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't load the weather/i)
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
    expect(screen.queryByText(/loading/i)).not.toBeInTheDocument()
  })

  it('strip variant shows an error state instead of the loading placeholder when the request fails', async () => {
    vi.mocked(request).mockRejectedValue(new Error('boom'))

    renderWidget({ variant: 'strip' })
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't load the weather/i)
    expect(screen.getByRole('region', { name: 'Weather' })).toBeInTheDocument()
    expect(screen.queryByText(/loading/i)).not.toBeInTheDocument()
  })

  it('strip variant offers "Use my location" when the server says the location is the default', async () => {
    vi.mocked(request).mockResolvedValue({
      ...weatherFixture,
      location_label: 'Anywhere',
      location_is_default: true,
    } satisfies WeatherResponse)

    renderWidget({ variant: 'strip' })
    expect(await screen.findByRole('button', { name: 'Use my location' })).toBeInTheDocument()
  })

  it('strip variant hides "Use my location" once a location is saved', async () => {
    vi.mocked(request).mockResolvedValue({ ...weatherFixture, location_is_default: false } satisfies WeatherResponse)

    renderWidget({ variant: 'strip' })
    expect(await screen.findByText(/Your location/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Use my location' })).not.toBeInTheDocument()
  })
})
