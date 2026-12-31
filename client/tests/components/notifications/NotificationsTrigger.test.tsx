import type { Consumer } from '@rails/actioncable'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type * as CableModule from '../../../src/api/cable'
import type * as ApiClientModule from '../../../src/api/client'
import { request } from '../../../src/api/client'
import NotificationsTrigger from '../../../src/components/notifications/NotificationsTrigger'
import { AuthProvider } from '../../../src/context/AuthContext'
import { NotificationsProvider } from '../../../src/context/NotificationsContext'
import { ToastProvider } from '../../../src/context/ToastContext'
import { VisitProvider } from '../../../src/context/VisitContext'
import type { NotificationsResponse } from '../../../src/types/notification'

vi.mock('../../../src/api/client', (): typeof ApiClientModule => ({
  request: vi.fn(),
  refreshAccessToken: vi.fn(),
  setAccessToken: vi.fn(),
  getAccessToken: vi.fn(() => null),
  setSessionExpiredHandler: vi.fn(),
}))

vi.mock('../../../src/api/cable', (): typeof CableModule => ({
  cableConsumer: (): Consumer => ({
    subscriptions: { create: () => ({ unsubscribe: () => {} }) },
    disconnect: () => {},
  }),
  disconnectCable: () => {},
}))

function renderTrigger() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <VisitProvider>
          <AuthProvider>
            <NotificationsProvider>
              <NotificationsTrigger />
            </NotificationsProvider>
          </AuthProvider>
        </VisitProvider>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('NotificationsTrigger', () => {
  afterEach(() => vi.mocked(request).mockReset())

  it('labels the bell with the unread count on success', async () => {
    vi.mocked(request).mockResolvedValue({
      unread_count: 3,
      week_count: 0,
      kind_counts: {},
      notifications: [],
    } satisfies NotificationsResponse)

    renderTrigger()
    expect(await screen.findByRole('button', { name: 'Notifications (3 unread)' })).toBeInTheDocument()
  })

  it('shows the unread count over the bell and keeps the tooltip short', async () => {
    vi.mocked(request).mockResolvedValue({
      unread_count: 12,
      week_count: 0,
      kind_counts: {},
      notifications: [],
    } satisfies NotificationsResponse)

    renderTrigger()
    const bell = await screen.findByRole('button', { name: 'Notifications (12 unread)' })
    expect(bell).toHaveTextContent('9+')
    fireEvent.mouseEnter(bell)
    expect(screen.getByRole('tooltip')).toHaveTextContent(/^Notifications$/)
  })

  it('labels the bell as unavailable instead of implying zero unread when the request fails', async () => {
    vi.mocked(request).mockRejectedValue(new Error('boom'))

    renderTrigger()
    expect(await screen.findByRole('button', { name: 'Notifications unavailable' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Notifications' })).not.toBeInTheDocument()
  })
})
