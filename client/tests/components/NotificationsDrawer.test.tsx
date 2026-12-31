import type { Consumer } from '@rails/actioncable'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type * as CableModule from '../../src/api/cable'
import type * as ApiClientModule from '../../src/api/client'
import { request } from '../../src/api/client'
import NotificationsDrawer from '../../src/components/NotificationsDrawer'
import { AuthProvider } from '../../src/context/AuthContext'
import { NotificationsProvider } from '../../src/context/NotificationsContext'
import { ToastProvider } from '../../src/context/ToastContext'
import { VisitProvider } from '../../src/context/VisitContext'
import { useNotificationsContext } from '../../src/hooks/useNotificationsContext'
import type { NotificationsResponse } from '../../src/types/notification'

vi.mock('../../src/api/client', (): typeof ApiClientModule => ({
  request: vi.fn(),
  refreshAccessToken: vi.fn(),
  setAccessToken: vi.fn(),
  getAccessToken: vi.fn(() => null),
  setSessionExpiredHandler: vi.fn(),
}))

vi.mock('../../src/api/cable', (): typeof CableModule => ({
  cableConsumer: (): Consumer => ({
    subscriptions: { create: () => ({ unsubscribe: () => {} }) },
    disconnect: () => {},
  }),
  disconnectCable: () => {},
}))

const PAGE_OF_MANY: NotificationsResponse = {
  unread_count: 31,
  week_count: 33,
  kind_counts: { care_due_water: { total: 31, unread: 31 }, achievement: { total: 2, unread: 0 } },
  notifications: Array.from({ length: 20 }, (_, index) => ({
    id: index + 1,
    kind: 'care_due_water',
    title: `Plant ${index + 1} needs water`,
    meta: 'due today',
    url: `/plants/${index + 1}`,
    params: { plant_nickname: `Plant ${index + 1}` },
    read_at: null,
    created_at: new Date().toISOString(),
  })),
}

function Harness() {
  const { openDrawer } = useNotificationsContext()
  return (
    <>
      <button type="button" onClick={openDrawer}>
        open
      </button>
      <NotificationsDrawer />
    </>
  )
}

function renderDrawer() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <VisitProvider>
          <AuthProvider>
            <NotificationsProvider>
              <MemoryRouter>
                <Harness />
              </MemoryRouter>
            </NotificationsProvider>
          </AuthProvider>
        </VisitProvider>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('NotificationsDrawer', () => {
  afterEach(() => {
    vi.mocked(request).mockReset()
    onlineManager.setOnline(true)
  })

  it('shows a skeleton while notifications load', async () => {
    vi.mocked(request).mockReturnValue(new Promise(() => {}))

    const user = userEvent.setup()
    renderDrawer()
    await user.click(screen.getByText('open'))
    expect(await screen.findByRole('status')).toHaveTextContent('Loading notifications…')
    expect(screen.queryByText(/caught up/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/unread ·/)).not.toBeInTheDocument()
  })

  it('shows the skeleton, not the caught-up state, when the first load happens offline', async () => {
    onlineManager.setOnline(false)

    const user = userEvent.setup()
    renderDrawer()
    await user.click(screen.getByText('open'))
    expect(await screen.findByRole('status')).toHaveTextContent('Loading notifications…')
    expect(screen.queryByText(/caught up/i)).not.toBeInTheDocument()
  })

  it('counts every notification the server has, not just the loaded page', async () => {
    vi.mocked(request).mockResolvedValue(PAGE_OF_MANY)

    const user = userEvent.setup()
    renderDrawer()
    await user.click(screen.getByText('open'))
    expect(await screen.findByText('31 unread · 33 this week')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /view all.*31/i })).toBeInTheDocument()
  })

  it('announces the unread count in the singular and the plural', async () => {
    vi.mocked(request).mockResolvedValue(PAGE_OF_MANY)

    const user = userEvent.setup()
    const { unmount } = renderDrawer()
    await user.click(screen.getByText('open'))
    expect(await screen.findByText('31 unread notifications')).toBeInTheDocument()
    unmount()

    vi.mocked(request).mockResolvedValue({ ...PAGE_OF_MANY, unread_count: 1 })
    renderDrawer()
    await user.click(screen.getByText('open'))
    expect(await screen.findByText('1 unread notification')).toBeInTheDocument()
  })

  it('marks everything read with one request', async () => {
    vi.mocked(request).mockResolvedValue(PAGE_OF_MANY)

    const user = userEvent.setup()
    renderDrawer()
    await user.click(screen.getByText('open'))
    await user.click(await screen.findByRole('button', { name: 'Mark all as read' }))

    const patches = vi.mocked(request).mock.calls.filter(([, , options]) => options?.method === 'PATCH')
    expect(patches.map(([path]) => path)).toEqual(['/api/v1/notifications/read_all'])
  })

  it('shows the caught-up empty state when there are no notifications', async () => {
    vi.mocked(request).mockResolvedValue({
      unread_count: 0,
      week_count: 0,
      kind_counts: {},
      notifications: [],
    } satisfies NotificationsResponse)

    const user = userEvent.setup()
    renderDrawer()
    await user.click(screen.getByText('open'))
    expect(await screen.findByText(/caught up/i)).toBeInTheDocument()
  })

  it('shows an error state instead of the caught-up empty state when the request fails', async () => {
    vi.mocked(request).mockRejectedValue(new Error('boom'))

    const user = userEvent.setup()
    renderDrawer()
    await user.click(screen.getByText('open'))
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't load your notifications/i)
    // A failed request must not be mistaken for "you're all caught up".
    expect(screen.queryByText(/caught up/i)).not.toBeInTheDocument()
  })
})
