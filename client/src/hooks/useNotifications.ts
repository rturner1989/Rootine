import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '../api/client'
import { queryKeys } from '../api/queryKeys'
import {
  notificationsReadAllResponseSchema,
  notificationsResponseSchema,
  notificationUpdateResponseSchema,
} from '../types/notification'

export function useNotifications() {
  return useQuery({
    queryKey: queryKeys.notifications,
    queryFn: () => request('/api/v1/notifications', notificationsResponseSchema),
    staleTime: 30_000,
  })
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) =>
      request(`/api/v1/notifications/${id}`, notificationUpdateResponseSchema, {
        method: 'PATCH',
        body: JSON.stringify({}),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
  })
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () =>
      request('/api/v1/notifications/read_all', notificationsReadAllResponseSchema, {
        method: 'PATCH',
        body: JSON.stringify({}),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
  })
}
