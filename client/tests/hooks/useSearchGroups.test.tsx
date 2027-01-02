import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { type Location, MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { AddPlantProvider } from '../../src/context/AddPlantContext'
import { AddSpaceProvider } from '../../src/context/AddSpaceContext'
import { useSearchGroups } from '../../src/hooks/useSearchGroups'
import type { Plant } from '../../src/types/plant'
import type { Space } from '../../src/types/space'
import { plantRecord, spaceRecord, speciesRecord } from '../helpers/records'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

const mockedRequest = vi.mocked(request)
const never = new Promise<never>(() => {})

type Served = { plants?: () => Promise<Plant[]>; spaces?: () => Promise<Space[]> }

function serve({ plants = async () => [plantRecord()], spaces = async () => [spaceRecord()] }: Served = {}) {
  mockedRequest.mockImplementation(async (url) => {
    const path = String(url)
    if (path === '/api/v1/plants') return plants()
    if (path === '/api/v1/spaces') return spaces()
    if (path.startsWith('/api/v1/species?')) return [speciesRecord({ id: 5, common_name: 'Boston Fern' })]
    throw new Error(`unexpected request: ${path}`)
  })
}

const seen = {} as { location: Location }

function Around() {
  seen.location = useLocation()
  return null
}

function renderGroups(initialQuery = '', entry: string | { search: string; state: unknown } = '/journal') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <Around />
        <AddPlantProvider>
          <AddSpaceProvider>{children}</AddSpaceProvider>
        </AddPlantProvider>
      </MemoryRouter>
    </QueryClientProvider>
  )
  const view = renderHook(({ query }) => useSearchGroups(query), { wrapper, initialProps: { query: initialQuery } })
  const group = (label: string) => view.result.current.find((candidate) => candidate.label === label)
  const titles = (label: string) => group(label)?.results.map((result) => result.title)
  return { ...view, group, titles }
}

function speciesRequests() {
  return mockedRequest.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith('/api/v1/species'))
}

const pauseTyping = () => act(() => new Promise((resolve) => setTimeout(resolve, 350)))

describe('useSearchGroups', () => {
  beforeEach(() => {
    mockedRequest.mockReset()
    serve()
  })

  it('offers the three plants most in need, the pages and the actions with no query', async () => {
    serve({
      plants: async () => [
        plantRecord({ id: 1, nickname: 'Abby' }),
        plantRecord({ id: 2, nickname: 'Bea' }),
        plantRecord({ id: 3, nickname: 'Zed', care_due: ['water'], days_until_water: -2 }),
        plantRecord({ id: 4, nickname: 'Yan', care_due: ['water'], days_until_water: 0 }),
      ],
    })
    const { result, titles } = renderGroups()

    await waitFor(() => expect(titles('Plants')).toEqual(['Zed', 'Yan', 'Abby']))
    expect(result.current.map((group) => group.label)).toEqual(['Plants', 'Go to', 'Actions'])
    expect(titles('Go to')).toEqual(['Home', 'Rooms', 'Journal', 'Find a plant', 'Me'])
    expect(titles('Actions')).toEqual(['Add a plant', 'Add a space'])
  })

  it('matches plants by nickname or species from the first letter, six at most', async () => {
    const ferns = Array.from({ length: 7 }, (_, index) => plantRecord({ id: index + 10, nickname: `Fern ${index}` }))
    serve({
      plants: async () => [
        ...ferns,
        plantRecord({ id: 1, nickname: 'Quill', species: speciesRecord({ common_name: 'Zebra Plant' }) }),
        plantRecord({ id: 2, nickname: 'Loner', species: null }),
      ],
    })
    const { rerender, titles } = renderGroups('Z')
    await waitFor(() => expect(titles('Plants')).toEqual(['Quill']))

    rerender({ query: 'FERN' })
    expect(titles('Plants')).toHaveLength(6)
  })

  it('asks for the active rooms only, so an archived one is never listed', async () => {
    const { titles } = renderGroups('living')

    await waitFor(() => expect(titles('Rooms')).toEqual(['Living Room']))
    const spaceRequests = mockedRequest.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('/spaces'))
    expect(new Set(spaceRequests)).toEqual(new Set(['/api/v1/spaces']))
  })

  it('makes no species request for one letter', async () => {
    const { group } = renderGroups('f')
    await pauseTyping()

    expect(speciesRequests()).toEqual([])
    expect(group('Species')).toBeUndefined()
  })

  it('sends one species request for a word typed quickly, to our own catalogue', async () => {
    const { rerender, group, titles } = renderGroups()
    for (const query of ['m', 'mo', 'mon', 'mons', 'monst', 'monste', 'monster', 'monstera ']) rerender({ query })

    expect(group('Species')?.isLoading).toBe(true)
    expect(titles('Species')).toEqual([])

    await waitFor(() => expect(titles('Species')).toEqual(['Boston Fern']))
    expect(speciesRequests()).toEqual(['/api/v1/species?q=monstera&scope=local'])
  })

  it('ends with the wider species search, below every match', async () => {
    const { result } = renderGroups('add a')
    await pauseTyping()

    await waitFor(() => expect(result.current.some((group) => group.isLoading)).toBe(false))
    expect(result.current.at(-2)?.label).toBe('Actions')
    expect(result.current.at(-1)).toMatchObject({ label: null, results: [{ title: 'Search all species for “add a”' }] })
  })

  it('encodes what was typed', async () => {
    renderGroups('50% a&b ')

    await waitFor(() => expect(speciesRequests()).toEqual(['/api/v1/species?q=50%25%20a%26b&scope=local']))
  })

  it('says a failed list failed, leaves the other groups working, and loads it on retry', async () => {
    let isDown = true
    serve({
      plants: async () => {
        if (isDown) throw new Error('down')
        return [plantRecord()]
      },
    })
    const { group, titles } = renderGroups()

    await waitFor(() => expect(titles('Plants')).toEqual(["Couldn't load plants"]))
    expect(titles('Go to')).toHaveLength(5)

    isDown = false
    act(() => {
      group('Plants')?.results[0].choose()
    })
    await waitFor(() => expect(titles('Plants')).toEqual(['Monty']))
  })

  describe('Rooms, under Go to', () => {
    const kitchen = spaceRecord({ id: 7, name: 'Kitchen', created_at: '2026-03-01T00:00:00Z' })
    const study = spaceRecord({ id: 9, name: 'Study', created_at: '2026-01-01T00:00:00Z' })
    const rooms = (view: ReturnType<typeof renderGroups>) =>
      view.group('Go to')?.results.find((result) => result.title === 'Rooms')

    it('opens the first room in the house', async () => {
      serve({ spaces: async () => [kitchen, study] })
      const view = renderGroups()
      await waitFor(() => expect(rooms(view)).toBeDefined())
      act(() => rooms(view)?.choose())

      expect(seen.location.pathname + seen.location.search).toBe('/?space_id=9')
    })

    it('is not there with no rooms, and is found by name', async () => {
      const found = renderGroups('roo')
      await waitFor(() => expect(found.titles('Go to')).toEqual(['Rooms']))
      found.unmount()

      serve({ spaces: async () => [] })
      const empty = renderGroups()
      await waitFor(() => expect(empty.titles('Actions')).toEqual(['Add a space']))
      expect(empty.titles('Go to')).toEqual(['Home', 'Journal', 'Find a plant', 'Me'])
    })

    it('keeps the entry and its mark for the room that is open already', async () => {
      serve({ spaces: async () => [kitchen, study] })
      const view = renderGroups('', { search: '?space_id=9', state: { from: 'here' } })
      await waitFor(() => expect(rooms(view)).toBeDefined())
      act(() => rooms(view)?.choose())

      expect(seen.location.search).toBe('?space_id=9')
      expect(seen.location.state).toEqual({ from: 'here' })
    })
  })

  it.each([
    ['leaves out Add a plant once the list is empty', async () => [], ['Add a space']],
    ['offers both with a room', async () => [spaceRecord()], ['Add a plant', 'Add a space']],
    ['offers both while rooms load', () => never, ['Add a plant', 'Add a space']],
    ['offers both when rooms fail', () => Promise.reject(new Error('down')), ['Add a plant', 'Add a space']],
  ])('%s', async (_name, spaces, expected) => {
    serve({ spaces })
    const { titles } = renderGroups()

    await waitFor(() => expect(titles('Plants')).toEqual(['Monty']))
    await waitFor(() => expect(titles('Actions')).toEqual(expected))
  })
})
