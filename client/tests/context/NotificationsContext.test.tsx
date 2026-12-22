import type { Consumer } from '@rails/actioncable'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type * as CableModule from '../../src/api/cable'
import { queryKeys } from '../../src/api/queryKeys'
import { NotificationsProvider } from '../../src/context/NotificationsContext'

vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 1 } }) }))

let receivedHandler: ((payload: unknown) => void) | undefined
vi.mock('../../src/api/cable', (): typeof CableModule => ({
  cableConsumer: (): Consumer => ({
    subscriptions: {
      create: (_channel, handlers) => {
        receivedHandler = handlers?.received
        return { unsubscribe: () => {} }
      },
    },
    disconnect: () => {},
  }),
  disconnectCable: () => {},
}))

function keysRefetchedOn(payload: unknown) {
  const queryClient = new QueryClient()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  render(
    <QueryClientProvider client={queryClient}>
      <NotificationsProvider>{null}</NotificationsProvider>
    </QueryClientProvider>,
  )
  receivedHandler?.(payload)
  return invalidate.mock.calls.map(([filters]) => filters?.queryKey)
}

describe('NotificationsProvider', () => {
  beforeEach(() => {
    receivedHandler = undefined
  })

  it('refetches the notifications alone for an ordinary note, or one it cannot read', () => {
    expect(keysRefetchedOn({ kind: 'care_due_water' })).toEqual([queryKeys.notifications])
    expect(keysRefetchedOn(undefined)).toEqual([queryKeys.notifications])
  })

  it('refetches everything the rain touched when a rainy day arrives', () => {
    const keys = keysRefetchedOn({ kind: 'rain_day' })

    for (const queryKey of [
      queryKeys.journal.all,
      queryKeys.plants.all,
      queryKeys.dashboard.all,
      queryKeys.notifications,
      queryKeys.profile,
    ]) {
      expect(keys).toContainEqual(queryKey)
    }
  })
})
