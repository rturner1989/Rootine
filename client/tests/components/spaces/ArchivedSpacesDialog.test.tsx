import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import ArchivedSpacesDialog from '../../../src/components/spaces/ArchivedSpacesDialog'
import { ServerError } from '../../../src/errors/ServerError'
import type { Space } from '../../../src/types/space'
import { spaceRecord } from '../../helpers/records'

const { toast } = vi.hoisted(() => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))
vi.mock('../../../src/context/ToastContext', () => ({ useToast: () => toast }))

const kitchen = spaceRecord({ id: 1, name: 'Kitchen' })
const study = spaceRecord({ id: 2, name: 'Study' })
const hall = spaceRecord({ id: 3, name: 'Hall' })

let archived: Space[]
let restore: (id: number) => unknown

function OpenDialog({ onClose, onRestored }: { onClose: () => void; onRestored: (space: Space) => void }) {
  const [isOpen, setIsOpen] = useState(true)
  const close = () => {
    setIsOpen(false)
    onClose()
  }
  return <ArchivedSpacesDialog open={isOpen} onClose={close} onRestored={onRestored} />
}

async function openDialog() {
  const onClose = vi.fn()
  const onRestored = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <OpenDialog onClose={onClose} onRestored={onRestored} />
    </QueryClientProvider>,
  )
  await screen.findByRole('button', { name: 'Restore Kitchen' })
  return { onClose, onRestored }
}

const restoreButton = (name: string) => screen.getByRole('button', { name: `Restore ${name}` })
const requestsToRestore = () => vi.mocked(request).mock.calls.filter(([, , options]) => options?.method === 'DELETE')

describe('ArchivedSpacesDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    archived = [kitchen, study, hall]
    restore = (id) => {
      const space = archived.find((one) => one.id === id)
      archived = archived.filter((one) => one.id !== id)
      return space
    }
    vi.mocked(request).mockImplementation(async (path, _schema, options) => {
      if (options?.method === 'DELETE')
        return restore(Number(String(path).match(/spaces\/(\d+)\/archive/)?.[1])) as never
      return archived as never
    })
  })

  it('stays open after a restore, says so, and moves focus to the next row', async () => {
    const { onClose, onRestored } = await openDialog()
    await userEvent.click(restoreButton('Kitchen'))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Restored Kitchen'))
    expect(onRestored).toHaveBeenCalledExactlyOnceWith(kitchen)
    expect(restoreButton('Study')).toHaveFocus()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Restore Kitchen' })).not.toBeInTheDocument())
    expect(onClose).not.toHaveBeenCalled()
  })

  it('moves focus back a row from the last one, and leaves it alone when the person has moved on', async () => {
    await openDialog()
    await userEvent.click(restoreButton('Hall'))
    await waitFor(() => expect(restoreButton('Study')).toHaveFocus())

    let answer = () => {}
    restore = () => new Promise<Space>((resolve) => (answer = () => resolve(study)))
    await userEvent.click(restoreButton('Study'))
    const done = screen.getByRole('button', { name: 'Done' })
    done.focus()
    answer()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Restored Study'))
    expect(done).toHaveFocus()
  })

  it('never moves focus to a row that is itself on its way out', async () => {
    await openDialog()
    const letListsBack: (() => void)[] = []
    vi.mocked(request).mockImplementation(async (path, _schema, options) => {
      if (options?.method === 'DELETE')
        return restore(Number(String(path).match(/spaces\/(\d+)\/archive/)?.[1])) as never
      return new Promise<never>((resolve) => letListsBack.push(() => resolve(archived as never)))
    })
    await userEvent.click(restoreButton('Study'))
    await waitFor(() => expect(restoreButton('Hall')).toHaveFocus())

    restoreButton('Kitchen').focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Restored Kitchen'))
    expect(restoreButton('Hall')).toHaveFocus()

    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Restored Hall'))
    expect(screen.getByRole('button', { name: 'Done' })).toHaveFocus()
  })

  it('takes focus to Done from a restored row someone went back to, as the lists take the row away', async () => {
    await openDialog()
    let letListsBack = () => {}
    vi.mocked(request).mockImplementation(async (_path, _schema, options) => {
      if (options?.method === 'DELETE') return restore(study.id) as never
      return new Promise<never>((resolve) => (letListsBack = () => resolve(archived as never)))
    })
    await userEvent.click(restoreButton('Study'))
    await waitFor(() => expect(restoreButton('Hall')).toHaveFocus())

    restoreButton('Study').focus()
    letListsBack()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Done' })).toHaveFocus())
    expect(restoreButton('Hall')).toBeInTheDocument()
  })

  it('closes itself with the last one', async () => {
    archived = [kitchen]
    const { onClose } = await openDialog()
    await userEvent.click(restoreButton('Kitchen'))

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('keeps a row that could not be restored, to be tried again', async () => {
    const { onRestored } = await openDialog()
    const succeed = restore
    restore = () => {
      throw new ServerError()
    }
    await userEvent.click(restoreButton('Kitchen'))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't restore Kitchen"))
    expect(onRestored).not.toHaveBeenCalled()
    expect(restoreButton('Kitchen')).toHaveFocus()

    restore = succeed
    await userEvent.click(restoreButton('Kitchen'))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Restored Kitchen'))
  })

  it('sends one request however often a row is pressed', async () => {
    await openDialog()
    restore = () => new Promise(() => {})
    await userEvent.dblClick(restoreButton('Kitchen'))

    expect(requestsToRestore()).toHaveLength(1)
    expect(restoreButton('Kitchen')).toHaveAttribute('aria-disabled', 'true')
  })
})
