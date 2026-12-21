import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import UndoRainDayDialog from '../../../src/components/journal/UndoRainDayDialog'
import { ToastProvider } from '../../../src/context/ToastContext'
import { ServerError } from '../../../src/errors/ServerError'

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

const mockedRequest = vi.mocked(request)

function renderDialog(onClose = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <UndoRainDayDialog rainDayId={31} onClose={onClose} />
      </ToastProvider>
    </QueryClientProvider>,
  )
  return onClose
}

describe('UndoRainDayDialog', () => {
  beforeEach(() => {
    mockedRequest.mockReset()
  })

  it('stays open until the server has removed the day, then closes and says so', async () => {
    let settle: () => void = () => {}
    mockedRequest.mockReturnValue(
      new Promise((resolve) => {
        settle = () => resolve(undefined)
      }),
    )
    const onClose = renderDialog()

    await userEvent.click(screen.getByRole('button', { name: 'Remove rainy day' }))
    expect(screen.getByRole('button', { name: 'Removing…' })).toBeDisabled()
    await userEvent.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()

    settle()
    expect(await screen.findByText('Rainy day removed')).toBeInTheDocument()
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  it('stays open and ready to retry when the server fails', async () => {
    mockedRequest.mockRejectedValue(new ServerError())
    const onClose = renderDialog()

    await userEvent.click(screen.getByRole('button', { name: 'Remove rainy day' }))

    expect(await screen.findByText("Couldn't remove that rainy day")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove rainy day' })).toBeEnabled()
    expect(onClose).not.toHaveBeenCalled()
  })
})
