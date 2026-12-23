import type { Consumer } from '@rails/actioncable'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type * as CableModule from '../../src/api/cable'
import { queryKeys } from '../../src/api/queryKeys'
import { NotificationsProvider } from '../../src/context/NotificationsContext'

let signedInUser: { id: number } | null = { id: 1 }
vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: signedInUser }) }))

let subscriptionCount = 0
let receivedHandler: ((payload: unknown) => void) | undefined
vi.mock('../../src/api/cable', (): typeof CableModule => ({
  cableConsumer: (): Consumer => ({
    subscriptions: {
      create: (_channel, handlers) => {
        receivedHandler = handlers?.received
        subscriptionCount += 1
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
    signedInUser = { id: 1 }
    subscriptionCount = 0
  })

  it('subscribes again when the same user signs out and back in', () => {
    const queryClient = new QueryClient()
    const tree = () => (
      <QueryClientProvider client={queryClient}>
        <NotificationsProvider>{null}</NotificationsProvider>
      </QueryClientProvider>
    )
    const { rerender } = render(tree())
    signedInUser = null
    rerender(tree())
    signedInUser = { id: 1 }
    rerender(tree())

    expect(subscriptionCount).toBe(2)
  })

  it('refetches the notifications alone for an ordinary note', () => {
    expect(keysRefetchedOn({ kind: 'care_due_water' })).toEqual([queryKeys.notifications])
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
