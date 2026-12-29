import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { ToastProvider } from '../../src/context/ToastContext'
import { UndoRainProvider } from '../../src/context/UndoRainContext'
import { useUndoRain } from '../../src/hooks/useUndoRain'
import { rainEntry } from '../helpers/journal'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

const mockedRequest = vi.mocked(request)

function Row({ day, rainDayId }: { day: string; rainDayId: number }) {
  const { askToUndoRain } = useUndoRain()
  return (
    <button type="button" onClick={() => askToUndoRain(rainEntry(['Olive'], { rain_day_id: rainDayId }))}>
      {day}
    </button>
  )
}

function renderRows() {
  const onAsk = vi.fn(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <UndoRainProvider onAsk={onAsk}>
          <Row day="Monday" rainDayId={31} />
          <Row day="Tuesday" rainDayId={32} />
        </UndoRainProvider>
      </ToastProvider>
    </QueryClientProvider>,
  )
  return onAsk
}

const confirm = () => screen.queryByRole('dialog', { name: "It didn't rain here?" })

describe('UndoRainProvider', () => {
  beforeEach(() => {
    mockedRequest.mockReset()
    mockedRequest.mockResolvedValue(undefined)
  })

  it('tells the journal it is asking, then asks, and removes the day it was asked about', async () => {
    const onAsk = renderRows()
    expect(confirm()).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Tuesday' }))
    expect(onAsk).toHaveBeenCalledOnce()
    expect(confirm()).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Remove rainy day' }))
    await waitFor(() => expect(confirm()).not.toBeInTheDocument())
    expect(String(mockedRequest.mock.calls[0]?.[0])).toBe('/api/v1/rain_days/32')
  })

  it("keeps another day's confirm open when an earlier answer arrives", async () => {
    let answer: () => void = () => {}
    mockedRequest.mockReturnValueOnce(new Promise((resolve) => (answer = () => resolve(undefined))))
    renderRows()
    await userEvent.click(screen.getByRole('button', { name: 'Monday' }))
    await userEvent.click(screen.getByRole('button', { name: 'Remove rainy day' }))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(confirm()).not.toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Tuesday' }))
    await act(async () => answer())
    expect(await screen.findByText('Rainy day removed')).toBeInTheDocument()
    expect(confirm()).toBeInTheDocument()
  })
})
