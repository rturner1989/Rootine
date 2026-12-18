import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '../../src/hooks/useNotifications'
import type {
  AppNotification,
  NotificationsReadAllResponse,
  NotificationsResponse,
  NotificationUpdateResponse,
} from '../../src/types/notification'
import {
  notificationsReadAllResponseSchema,
  notificationsResponseSchema,
  notificationUpdateResponseSchema,
} from '../../src/types/notification'

// These hooks only read `request` from api/client.
vi.mock('../../src/api/client', () => ({
  request: vi.fn(),
}))

const mockedRequest = vi.mocked(request)

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

// appNotificationSchema requires every field — ApplicationNotifier#as_json
// always ships the full set, no optionals besides the nullable ones below.
// meta/url/params are populated here because a real care-due notification
// (CareDue::WaterNotifier) always sets them — an all-nulls fixture would
// only ever exercise the nullable branch, not the shape Rails actually sends.
const NOTIFICATION_FIXTURE = {
  id: 1,
  kind: 'care_due_water',
  title: 'Wilty needs water',
  meta: '11 days overdue',
  url: '/plants/83',
  params: { plant_id: 83, days_overdue: 11, plant_nickname: 'Wilty' },
  read_at: null,
  created_at: '2026-05-01T00:00:00Z',
} satisfies AppNotification

describe('useNotifications hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('useNotifications()', () => {
    it('fetches /api/v1/notifications and exposes the parsed payload', async () => {
      mockedRequest.mockResolvedValue({
        unread_count: 3,
        week_count: 1,
        kind_counts: { care_due_water: { total: 3, unread: 3 } },
        notifications: [NOTIFICATION_FIXTURE],
      } satisfies NotificationsResponse)
      const { result } = renderHook(() => useNotifications(), { wrapper: makeWrapper() })

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(mockedRequest).toHaveBeenCalledWith('/api/v1/notifications', notificationsResponseSchema)
      expect(result.current.data?.unread_count).toBe(3)
      expect(result.current.data?.notifications).toHaveLength(1)
    })
  })

  describe('useMarkNotificationRead()', () => {
    it('PATCHes /api/v1/notifications/:id and invalidates the notifications query', async () => {
      mockedRequest.mockResolvedValue({
        unread_count: 2,
        notification: { ...NOTIFICATION_FIXTURE, id: 7, read_at: '2026-05-01T00:00:00Z' },
      } satisfies NotificationUpdateResponse)
      const { result } = renderHook(() => useMarkNotificationRead(), { wrapper: makeWrapper() })

      result.current.mutate(7)

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(mockedRequest).toHaveBeenCalledWith('/api/v1/notifications/7', notificationUpdateResponseSchema, {
        method: 'PATCH',
        body: JSON.stringify({}),
      })
    })
  })

  describe('useMarkAllNotificationsRead()', () => {
    it('PATCHes /api/v1/notifications/read_all once', async () => {
      mockedRequest.mockResolvedValue({ unread_count: 0 } satisfies NotificationsReadAllResponse)
      const { result } = renderHook(() => useMarkAllNotificationsRead(), { wrapper: makeWrapper() })

      result.current.mutate()

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(mockedRequest).toHaveBeenCalledTimes(1)
      expect(mockedRequest).toHaveBeenCalledWith('/api/v1/notifications/read_all', notificationsReadAllResponseSchema, {
        method: 'PATCH',
        body: JSON.stringify({}),
      })
    })
  })
})
