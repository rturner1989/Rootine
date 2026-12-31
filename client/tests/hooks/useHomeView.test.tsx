import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import VisitContext, { type Visit } from '../../src/context/VisitContext'
import { useHomeView } from '../../src/hooks/useHomeView'

const { auth } = vi.hoisted(() => ({ auth: { user: null as { home_view: string } | null } }))
vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => auth }))

function shownAt(address: string, houseFailure: Visit['houseFailure'] = null) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[address]}>
      <VisitContext.Provider value={{ houseFailure } as Visit}>{children}</VisitContext.Provider>
    </MemoryRouter>
  )
  return renderHook(useHomeView, { wrapper }).result.current
}

describe('useHomeView', () => {
  beforeEach(() => {
    auth.user = { home_view: 'house' }
  })

  it('puts the saved view, the address and a failure together', () => {
    expect(shownAt('/')).toEqual({ view: 'house', standIn: null })
    expect(shownAt('/?view=simple')).toEqual({ view: 'simple', standIn: 'asked' })
    expect(shownAt('/', 'lost')).toEqual({ view: 'simple', standIn: 'lost' })

    auth.user = { home_view: 'simple' }
    expect(shownAt('/', 'lost')).toEqual({ view: 'simple', standIn: null })
  })

  it('is the house for as long as the account is not known', () => {
    auth.user = null
    expect(shownAt('/')).toEqual({ view: 'house', standIn: null })
  })
})
