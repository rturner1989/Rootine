import { renderHook } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useHomeView } from '../../src/hooks/useHomeView'
import { useShowsWeather } from '../../src/hooks/useShowsWeather'
import { useSpaces } from '../../src/hooks/useSpaces'
import type { HomeView } from '../../src/types/user'
import { spaceRecord } from '../helpers/records'

vi.mock('../../src/hooks/useHomeView', () => ({ useHomeView: vi.fn() }))
vi.mock('../../src/hooks/useSpaces', () => ({ useSpaces: vi.fn() }))

const SPACES = [
  spaceRecord({ id: 1, category: 'indoor' }),
  spaceRecord({ id: 2, category: 'outdoor' }),
  spaceRecord({ id: 3, category: 'indoor', archived_at: '2027-01-01T09:00:00Z' }),
]

function showsWeatherAt(path: string, view: HomeView = 'house'): boolean {
  vi.mocked(useHomeView).mockReturnValue({ view } as ReturnType<typeof useHomeView>)
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
  )
  return renderHook(() => useShowsWeather(), { wrapper }).result.current
}

beforeEach(() => {
  vi.mocked(useSpaces).mockReturnValue({ data: SPACES } as ReturnType<typeof useSpaces>)
})

describe('useShowsWeather', () => {
  it.each([
    ['the whole house', '/', true],
    ['an indoor room', '/?space_id=1', false],
    ['an outdoor room', '/?space_id=2', true],
    ['an archived room, which the house does not open', '/?space_id=3', true],
    ['an address naming no room', '/?space_id=99', true],
    ['a plant brought forward', '/?plant_id=1', true],
    ['another page', '/journal', false],
  ])('on %s (%s): %s', (_place, path, isShown) => {
    expect(showsWeatherAt(path)).toBe(isShown)
  })

  it('waits to know the room, so the pill never comes only to go', () => {
    vi.mocked(useSpaces).mockReturnValue({ data: undefined, isPending: true } as ReturnType<typeof useSpaces>)

    expect(showsWeatherAt('/?space_id=1')).toBe(false)
    expect(showsWeatherAt('/')).toBe(true)
  })

  it('always shows on the Simple view, which opens no room', () => {
    expect(showsWeatherAt('/?space_id=1', 'simple')).toBe(true)
  })
})
