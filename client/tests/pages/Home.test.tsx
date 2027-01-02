import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { request } from '../../src/api/client'
import { queryKeys } from '../../src/api/queryKeys'
import { VisitProvider } from '../../src/context/VisitContext'
import { NotFoundError } from '../../src/errors/NotFoundError'
import { ServerError } from '../../src/errors/ServerError'
import { UnauthorizedError } from '../../src/errors/UnauthorizedError'
import { ValidationError } from '../../src/errors/ValidationError'
import { useLogCare, useUpdatePlant } from '../../src/hooks/usePlants'
import { useVisit } from '../../src/hooks/useVisit'
import Home from '../../src/pages/Home'
import type { Plant } from '../../src/types/plant'
import type { Space } from '../../src/types/space'
import type { HouseRoom } from '../../src/utils/house/rooms'
import { plantRecord, spaceRecord } from '../helpers/records'

const { account, toast, openAddPlant, openAddSpace, openDialogs } = vi.hoisted(() => ({
  account: { name: 'Rob', timezone: 'UTC', home_view: 'simple' },
  openDialogs: { addPlant: false, addSpace: false },
  toast: { success: vi.fn(), error: vi.fn((..._args: unknown[]) => 42), dismiss: vi.fn() },
  openAddPlant: vi.fn(),
  openAddSpace: vi.fn(),
}))

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))
vi.mock('../../src/context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => ({ user: account }) }))
vi.mock('../../src/hooks/useProfile', () => ({ useProfile: () => ({ data: undefined }) }))
vi.mock('../../src/hooks/useAddPlant', () => ({
  useAddPlant: () => ({ open: openAddPlant, isOpen: openDialogs.addPlant }),
}))
vi.mock('../../src/hooks/useAddSpace', () => ({
  useAddSpace: () => ({ open: openAddSpace, isOpen: openDialogs.addSpace }),
}))

const { isPresent } = vi.hoisted(() => ({ isPresent: { value: true } }))
vi.mock('motion/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('motion/react')>()),
  useIsPresent: () => isPresent.value,
}))

const { createStage } = vi.hoisted(() => ({
  createStage: vi.fn(() => ({
    show: vi.fn(),
    stand: vi.fn(),
    placeShut: vi.fn(),
    finishOpening: vi.fn(),
    clearLeft: vi.fn(),
    clearTop: vi.fn(),
    destroy: vi.fn(),
    light: vi.fn(),
    lightPlant: vi.fn(),
    turnBy: vi.fn(),
    tiltBy: vi.fn(),
    resetView: vi.fn(),
    setReducedMotion: vi.fn(),
    placeLabels: vi.fn(),
    placePlot: vi.fn(),
    hoverPlot: vi.fn(),
    focus: vi.fn(),
  })),
}))
vi.mock('../../src/scene/stage', () => ({ createStage }))

// The callbacks Home's house hands the stage. The mock's calls are typed as
// empty, and the test may not import the stage's own types (the scene-wall rule).
function lastStageOptions() {
  return (
    createStage.mock.calls.at(-1) as unknown as [
      HTMLCanvasElement,
      {
        onDrawn: (drawn: 'shut' | 'house') => void
        onOpened: () => void
        onLost: () => void
        onHouseWhole: () => void
        onRoomArrived: (roomId: number) => void
        onChoosePlant: (plantId: number) => void
        onPoint: (pointed: { roomId: number | null; plantId: number | null }) => void
      },
    ]
  )[1]
}

// The 3D code has loaded and the stage reports what the canvas shows.
async function draw(drawn: 'shut' | 'house' = 'house') {
  await waitFor(() => expect(createStage).toHaveBeenCalled())
  act(() => lastStageOptions().onDrawn(drawn))
}

function giveWebGL2(hasIt: boolean) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((kind: string) =>
    kind === 'webgl2' && hasIt
      ? ({ getExtension: () => null } as unknown as WebGL2RenderingContext)
      : null) as HTMLCanvasElement['getContext'])
}

const kitchen = spaceRecord({ id: 1, name: 'Kitchen', light_level: 'bright' })
const balcony = spaceRecord({ id: 2, name: 'Balcony', category: 'outdoor' })
const thirstyMonty = plantRecord({
  id: 1,
  nickname: 'Monty',
  space_id: 2,
  care_due: ['water'],
  days_until_water: 0,
  health_state: 'thirsty',
})
const wateredMonty: Plant = { ...thirstyMonty, care_due: [], days_until_water: 7, health_state: 'thriving' }
const heldFern = plantRecord({ id: 2, nickname: 'Fern', space_id: 2, left_to_rain: true, days_until_water: -1 })

type Answer = () => unknown
let server: Record<string, Answer>

function serve(answers: { plants?: Plant[]; spaces?: Space[]; archived?: Space[] } & Record<string, unknown>) {
  server = {
    'GET /api/v1/plants': () => answers.plants ?? [thirstyMonty, heldFern],
    'GET /api/v1/spaces': () => answers.spaces ?? [kitchen, balcony],
    'GET /api/v1/spaces?scope=archived': () => answers.archived ?? [],
    'GET /api/v1/achievements': () => ({ achievements: [] }),
  }
}

function careLogsSent() {
  return vi.mocked(request).mock.calls.filter(([path]) => String(path).endsWith('/care_logs'))
}

function PlantPage() {
  const logCare = useLogCare(1)
  const updatePlant = useUpdatePlant()
  return (
    <>
      <button type="button" onClick={() => logCare.mutate({ care_type: 'watering' })}>
        Log watering
      </button>
      <button type="button" onClick={() => logCare.mutate({ care_type: 'watering', performed_on: '2026-12-01' })}>
        Log an earlier watering
      </button>
      <button type="button" onClick={() => updatePlant.mutate({ id: 1, space_id: 1 })}>
        Move to Kitchen
      </button>
    </>
  )
}

// Signing in happens on another page, which then sends the person Home.
function SignIn() {
  const { arrive } = useVisit()
  const navigate = useNavigate()
  const signIn = () => {
    arrive()
    navigate('/')
  }
  return (
    <button type="button" onClick={signIn}>
      Sign in
    </button>
  )
}

function renderHome(address = '/', { strict = false, prepare = (_client: QueryClient) => {} } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 120_000 }, mutations: { retry: false } },
  })
  prepare(client)
  const router = createMemoryRouter(
    [
      {
        element: (
          <main tabIndex={-1}>
            <Home />
          </main>
        ),
        children: ['/', '/spaces/:id', '/plants/:id/summary'].map((path) => ({ path, element: null })),
      },
      { path: '/me', element: <p>Me page</p> },
      { path: '/login', element: <SignIn /> },
      { path: '/plants/1', element: <PlantPage /> },
    ],
    { initialEntries: [address] },
  )
  render(
    <QueryClientProvider client={client}>
      <VisitProvider>
        <RouterProvider router={router} />
      </VisitProvider>
    </QueryClientProvider>,
    { reactStrictMode: strict },
  )
  return { client, router }
}

const notice = () => {
  const box = screen.getByText(/Your home view is still set to House/).closest('div')
  if (!box) throw new Error('no notice')
  return box
}

const openedRoom = (name: string) => screen.findByRole('region', { name })

async function chooseFromMenu(name: string, item: string) {
  await userEvent.click(await screen.findByRole('button', { name: `${name} actions` }))
  await userEvent.click(await screen.findByRole('menuitem', { name: item }))
}

describe('Home', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    account.home_view = 'simple'
    Element.prototype.scrollIntoView = vi.fn()
    serve({})
    vi.mocked(request).mockImplementation(async (path, _schema, options) => {
      const answer = server[`${options?.method ?? 'GET'} ${path}`]
      if (!answer) throw new Error(`Nothing served at ${options?.method ?? 'GET'} ${path}`)
      return answer() as never
    })
  })

  afterEach(() => {
    onlineManager.setOnline(true)
  })

  describe('what it shows', () => {
    it('counts the same plants in the headline, the rooms and the tiles', async () => {
      renderHome()

      expect(await screen.findByRole('heading', { level: 1, name: 'Monty needs you today.' })).toBeInTheDocument()
      const rooms = screen.getAllByRole('region')
      expect(rooms.map((room) => within(room).getByRole('heading', { level: 2 }).textContent)).toEqual([
        'Balcony',
        'Kitchen',
      ])
      expect(within(rooms[0]).getByText('2 plants · outdoors')).toBeInTheDocument()
      expect(within(rooms[0]).getByText('Monty is waiting on you.')).toBeInTheDocument()
      expect(within(rooms[1]).getByText('0 plants · Bright light · average humidity')).toBeInTheDocument()
      expect(within(rooms[1]).getByRole('heading', { level: 3, name: 'No plants in here yet' })).toBeInTheDocument()
      expect(document.querySelectorAll('.plant-tile-due')).toHaveLength(1)
    })

    it('names each tile and its buttons, a held plant without the coral edge', async () => {
      renderHome()

      expect(await screen.findByRole('link', { name: 'Monty, thirsty, Water · due today' })).toHaveAttribute(
        'href',
        '/plants/1',
      )
      expect(screen.getByRole('button', { name: 'Water Monty' })).toBeInTheDocument()
      const fern = screen.getByRole('link', { name: 'Fern, thriving, Skipping water · rain expected' })
      expect(fern.closest('li')).not.toHaveClass('plant-tile-due')
      expect(screen.getByRole('button', { name: 'Water anyway Fern' })).toBeInTheDocument()
    })

    it('offers a feed and the held watering side by side', async () => {
      serve({ plants: [{ ...heldFern, care_due: ['feed'], days_until_feed: 0 }] })
      renderHome()

      expect(await screen.findByRole('button', { name: 'Feed Fern' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Water anyway Fern' })).toBeInTheDocument()
    })

    it('asks for a plant once when its tile is pointed at', async () => {
      renderHome()
      server['GET /api/v1/plants/1'] = () => thirstyMonty
      const link = await screen.findByRole('link', { name: /^Monty,/ })

      fireEvent.pointerEnter(link, { pointerType: 'mouse' })
      fireEvent.pointerEnter(link, { pointerType: 'mouse' })

      await waitFor(() =>
        expect(vi.mocked(request).mock.calls.filter(([path]) => path === '/api/v1/plants/1')).toHaveLength(1),
      )
    })

    it('shows the skeleton while a first load waits for the network', () => {
      onlineManager.setOnline(false)
      renderHome()

      expect(screen.getByText('Loading your plants…')).toBeInTheDocument()
    })

    it('stays open when the connection returns and the milestones are asked for', async () => {
      server['GET /api/v1/achievements'] = () => new Promise(() => {})
      onlineManager.setOnline(false)
      renderHome('/', {
        prepare: (client) => {
          client.setQueryData(queryKeys.plants.all, [thirstyMonty])
          client.setQueryData(queryKeys.spaces.list('active'), [kitchen, balcony])
        },
      })
      const tile = screen.getByRole('link', { name: /^Monty,/ })

      await act(async () => onlineManager.setOnline(true))
      await waitFor(() => expect(request).toHaveBeenCalledWith('/api/v1/achievements', expect.anything()))
      expect(tile).toBeInTheDocument()
    })

    it('says so when the lists fail, and tries again', async () => {
      server['GET /api/v1/plants'] = () => {
        throw new ServerError()
      }
      renderHome()
      expect(await screen.findByRole('heading', { name: 'The house would not open' })).toBeInTheDocument()

      serve({})
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(await screen.findByRole('link', { name: /^Monty,/ })).toBeInTheDocument()
    })

    it('keeps the tiles when a refresh fails', async () => {
      const { client } = renderHome()
      await screen.findByRole('link', { name: /^Monty,/ })
      server['GET /api/v1/plants'] = () => {
        throw new ServerError()
      }

      await act(() => client.invalidateQueries({ queryKey: queryKeys.plants.all }))
      expect(screen.getByRole('link', { name: /^Monty,/ })).toBeInTheDocument()
    })

    it('waits for the milestones, but not past a first failure', async () => {
      let failMilestones = () => {}
      server['GET /api/v1/achievements'] = () =>
        new Promise((_resolve, reject) => {
          failMilestones = () => reject(new ServerError())
        })
      const { client } = renderHome()
      await waitFor(() => expect(client.getQueryData(queryKeys.plants.all)).toBeDefined())
      expect(screen.getByText('Loading your plants…')).toBeInTheDocument()

      await act(async () => failMilestones())
      expect(await screen.findByRole('link', { name: /^Monty,/ })).toBeInTheDocument()
      expect(await screen.findByText("Couldn't load your milestones just now.")).toBeInTheDocument()

      // Trying again leaves the page, and the button being pressed, where they are.
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(screen.getByRole('link', { name: /^Monty,/ })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus()
    })

    it('opens with the plants it has when the milestones wait for the network', () => {
      onlineManager.setOnline(false)
      renderHome('/', {
        prepare: (client) => {
          client.setQueryData(queryKeys.plants.all, [thirstyMonty])
          client.setQueryData(queryKeys.spaces.list('active'), [kitchen, balcony])
        },
      })
      expect(screen.getByRole('link', { name: /^Monty,/ })).toBeInTheDocument()
    })

    it('invites a first space when there are no rooms, with the archived ones under it', async () => {
      serve({ spaces: [], plants: [], archived: [kitchen] })
      renderHome()

      expect(await screen.findByRole('heading', { level: 1, name: "Nobody's moved in yet" })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Add your first space' }))
      expect(openAddSpace).toHaveBeenCalledOnce()
      expect(await screen.findByRole('button', { name: 'Archived spaces · 1' })).toBeInTheDocument()
    })
  })

  describe('care from a tile', () => {
    function answerCareWith(answer: Answer) {
      server['POST /api/v1/plants/1/care_logs'] = answer
    }

    it('sends one log for two quick presses, then clears the tile and keeps focus on it', async () => {
      renderHome()
      const button = await screen.findByRole('button', { name: 'Water Monty' })
      answerCareWith(() => {
        serve({ plants: [wateredMonty, heldFern] })
        return {}
      })

      button.focus()
      fireEvent.click(button)
      fireEvent.click(button)

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Watered Monty'))
      expect(careLogsSent()).toHaveLength(1)
      expect(careLogsSent()[0][2]?.method).toBe('POST')
      expect(JSON.parse(String(careLogsSent()[0][2]?.body))).toEqual({
        care_log: { care_type: 'watering', narration: expect.any(String) },
      })
      expect(screen.getByRole('heading', { level: 1, name: 'Nothing needs you today.' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Monty, thriving, Water in 7 days' })).toHaveFocus()
    })

    // StrictMode runs the effects again of a tile React moves in the list, which
    // must not read as the tile leaving.
    it('keeps focus on a tile that moves down its room once cared for', async () => {
      const fern = { ...heldFern, left_to_rain: false, days_until_water: 3 }
      renderHome('/', { strict: true })
      const button = await screen.findByRole('button', { name: 'Water Monty' })
      answerCareWith(() => {
        serve({ plants: [fern, wateredMonty] })
        return {}
      })

      button.focus()
      await userEvent.click(button)

      const moved = await screen.findByRole('link', { name: 'Monty, thriving, Water in 7 days' })
      expect(moved.closest('li')?.previousElementSibling).toHaveTextContent('Fern')
      await act(async () => {})
      expect(moved).toHaveFocus()
    })

    it('leaves focus alone when it has moved on', async () => {
      renderHome()
      const button = await screen.findByRole('button', { name: 'Water Monty' })
      let answerCare: (value: unknown) => void = () => {}
      answerCareWith(() => new Promise((resolve) => (answerCare = resolve)))
      fireEvent.click(button)
      await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'))
      const elsewhere = screen.getByRole('link', { name: /^Fern,/ })
      elsewhere.focus()

      serve({ plants: [wateredMonty, heldFern] })
      await act(async () => answerCare({}))

      await waitFor(() => expect(toast.success).toHaveBeenCalled())
      expect(elsewhere).toHaveFocus()
    })

    it('stays off after a save whose refresh failed, until a newer list arrives', async () => {
      const { client } = renderHome()
      const button = await screen.findByRole('button', { name: 'Water Monty' })
      answerCareWith(() => {
        server['GET /api/v1/plants'] = () => {
          throw new ServerError()
        }
        return {}
      })
      fireEvent.click(button)
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Watered Monty'))

      expect(button).toHaveAttribute('aria-disabled', 'true')
      expect(button).toHaveAttribute('aria-busy', 'false')
      fireEvent.click(button)
      expect(careLogsSent()).toHaveLength(1)

      // Still due by the new list, as when someone undid the log elsewhere.
      serve({})
      await act(() => client.invalidateQueries({ queryKey: queryKeys.plants.all }))
      await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'false'))
    })

    it('ignores the answer of a list that was loading when the care was saved', async () => {
      const { client } = renderHome()
      await screen.findByRole('button', { name: 'Water Monty' })
      let answerOldList: (value: unknown) => void = () => {}
      server['GET /api/v1/plants'] = () => new Promise((resolve) => (answerOldList = resolve))
      act(() => {
        client.invalidateQueries({ queryKey: queryKeys.plants.all })
      })
      answerCareWith(() => {
        serve({ plants: [wateredMonty, heldFern] })
        return {}
      })
      fireEvent.click(screen.getByRole('button', { name: 'Water Monty' }))
      await waitFor(() => expect(toast.success).toHaveBeenCalled())

      await act(async () => answerOldList([thirstyMonty, heldFern]))
      expect(screen.getByRole('link', { name: 'Monty, thriving, Water in 7 days' })).toBeInTheDocument()
    })

    it('offline, offers Retry at once and sends nothing by itself later', async () => {
      renderHome()
      const button = await screen.findByRole('button', { name: 'Water Monty' })
      onlineManager.setOnline(false)
      answerCareWith(() => {
        throw new TypeError('Failed to fetch')
      })
      fireEvent.click(button)

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith("Couldn't log watering for Monty", {
          action: { label: 'Retry', onClick: expect.any(Function) },
        }),
      )
      await act(async () => onlineManager.setOnline(true))
      expect(careLogsSent()).toHaveLength(1)
    })

    it.each([
      ['fails', () => Promise.reject(new UnauthorizedError())],
      ['is refused as not found', () => Promise.reject(new NotFoundError())],
      ['lands', () => Promise.resolve({})],
    ])('says nothing when a save %s after its session has ended', async (_outcome, settle) => {
      const { client } = renderHome()
      client.setQueryData(queryKeys.profile, { id: 1 })
      let finishSave = () => {}
      const saving = new Promise<void>((resolve) => {
        finishSave = resolve
      })
      server['POST /api/v1/plants/1/care_logs'] = () => saving.then(settle)

      await userEvent.click(await screen.findByRole('button', { name: 'Water Monty' }))
      await waitFor(() => expect(careLogsSent()).toHaveLength(1))
      await act(async () => {
        client.clear()
        client.setQueryData(queryKeys.profile, { id: 2 })
        finishSave()
        await new Promise((resolve) => setTimeout(resolve, 20))
      })

      expect(toast.error).not.toHaveBeenCalled()
      expect(toast.success).not.toHaveBeenCalled()
    })

    it('retries from the toast after the page has gone', async () => {
      const { router } = renderHome()
      const button = await screen.findByRole('button', { name: 'Water Monty' })
      answerCareWith(() => {
        throw new ServerError()
      })
      fireEvent.click(button)
      await waitFor(() => expect(toast.error).toHaveBeenCalled())
      await act(() => router.navigate('/me'))

      answerCareWith(() => ({}))
      const [, options] = toast.error.mock.calls[0] as [string, { action: { onClick: () => void } }]
      await act(async () => options.action.onClick())

      expect(toast.dismiss).toHaveBeenCalledWith(42)
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Watered Monty'))
    })

    function retryFrom(call: number) {
      const [, options] = toast.error.mock.calls[call] as [string, { action: { onClick: () => void } }]
      options.action.onClick()
    }

    it('logs once however often Retry is pressed', async () => {
      renderHome()
      answerCareWith(() => {
        throw new ServerError()
      })
      fireEvent.click(await screen.findByRole('button', { name: 'Water Monty' }))
      await waitFor(() => expect(toast.error).toHaveBeenCalled())

      answerCareWith(() => ({}))
      await act(async () => {
        retryFrom(0)
        retryFrom(0)
      })
      await waitFor(() => expect(toast.success).toHaveBeenCalledOnce())
      await act(async () => retryFrom(0))
      expect(careLogsSent()).toHaveLength(2)
    })

    it('takes the old error away on a new press, and its Retry logs nothing once that saved', async () => {
      renderHome()
      answerCareWith(() => {
        throw new ServerError()
      })
      const button = await screen.findByRole('button', { name: 'Water Monty' })
      fireEvent.click(button)
      await waitFor(() => expect(toast.error).toHaveBeenCalled())
      await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'false'))

      answerCareWith(() => ({}))
      fireEvent.click(button)
      expect(toast.dismiss).toHaveBeenCalledWith(42)
      await waitFor(() => expect(toast.success).toHaveBeenCalled())
      await act(async () => retryFrom(0))
      expect(careLogsSent()).toHaveLength(2)
    })

    async function failToWaterThenLog(button: 'Log watering' | 'Log an earlier watering') {
      const { router } = renderHome()
      answerCareWith(() => {
        throw new ServerError()
      })
      fireEvent.click(await screen.findByRole('button', { name: 'Water Monty' }))
      await waitFor(() => expect(toast.error).toHaveBeenCalled())
      await act(() => router.navigate('/plants/1'))
      answerCareWith(() => ({}))
      await act(async () => fireEvent.click(screen.getByRole('button', { name: button })))
      await waitFor(() => expect(careLogsSent()).toHaveLength(2))
      return router
    }

    it("counts care logged on the plant's page: Retry sends nothing", async () => {
      await failToWaterThenLog('Log watering')
      await act(async () => retryFrom(0))
      expect(careLogsSent()).toHaveLength(2)
    })

    it('still retries after a log for an earlier day', async () => {
      await failToWaterThenLog('Log an earlier watering')
      await act(async () => retryFrom(0))
      expect(careLogsSent()).toHaveLength(3)
    })

    it('still retries while a log for an earlier day is being saved', async () => {
      const { router } = renderHome()
      answerCareWith(() => {
        throw new ServerError()
      })
      fireEvent.click(await screen.findByRole('button', { name: 'Water Monty' }))
      await waitFor(() => expect(toast.error).toHaveBeenCalled())
      await act(() => router.navigate('/plants/1'))
      answerCareWith(() => new Promise(() => {}))
      fireEvent.click(screen.getByRole('button', { name: 'Log an earlier watering' }))
      await waitFor(() => expect(careLogsSent()).toHaveLength(2))

      await act(async () => retryFrom(0))
      expect(careLogsSent()).toHaveLength(3)
    })

    it("doesn't hold the tile for care logged offline on the plant's page", async () => {
      const { router } = renderHome()
      await screen.findByRole('button', { name: 'Water Monty' })
      await act(() => router.navigate('/plants/1'))
      onlineManager.setOnline(false)
      answerCareWith(() => {
        throw new TypeError('Failed to fetch')
      })
      await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Log watering' })))
      await act(() => router.navigate('/'))
      expect(await screen.findByRole('button', { name: 'Water Monty' })).toHaveAttribute('aria-disabled', 'false')

      await act(async () => onlineManager.setOnline(true))
      expect(careLogsSent()).toHaveLength(1)
    })

    it("keeps the button off after care logged on the plant's page, until a newer list arrives", async () => {
      const { client, router } = renderHome()
      await screen.findByRole('button', { name: 'Water Monty' })
      await act(() => router.navigate('/plants/1'))
      answerCareWith(() => ({}))
      server['GET /api/v1/plants'] = () => {
        throw new ServerError()
      }
      await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Log watering' })))
      await waitFor(() => expect(careLogsSent()).toHaveLength(1))
      await act(() => router.navigate('/'))

      const button = await screen.findByRole('button', { name: 'Water Monty' })
      expect(button).toHaveAttribute('aria-disabled', 'true')
      serve({})
      await act(() => client.invalidateQueries({ queryKey: queryKeys.plants.all }))
      await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'false'))
    })

    it("leaves one care's error and Retry alone while the other is logged", async () => {
      serve({ plants: [{ ...thirstyMonty, care_due: ['water', 'feed'], days_until_feed: 0 }] })
      renderHome()
      answerCareWith(() => {
        throw new ServerError()
      })
      fireEvent.click(await screen.findByRole('button', { name: 'Feed Monty' }))
      await waitFor(() => expect(toast.error).toHaveBeenCalled())
      const water = screen.getByRole('button', { name: 'Water Monty' })
      await waitFor(() => expect(water).toHaveAttribute('aria-disabled', 'false'))

      answerCareWith(() => new Promise(() => {}))
      fireEvent.click(water)
      await waitFor(() => expect(careLogsSent()).toHaveLength(2))
      expect(toast.dismiss).not.toHaveBeenCalled()

      await act(async () => retryFrom(0))
      expect(careLogsSent()).toHaveLength(3)
      expect(JSON.parse(String(careLogsSent()[2][2]?.body))).toEqual({
        care_log: { care_type: 'feeding', narration: expect.any(String) },
      })
    })

    it('is still busy when someone leaves Home and comes back before the save lands', async () => {
      const { router } = renderHome()
      answerCareWith(() => new Promise(() => {}))
      fireEvent.click(await screen.findByRole('button', { name: 'Water Monty' }))
      await act(() => router.navigate('/me'))
      await act(() => router.navigate('/'))

      const button = await screen.findByRole('button', { name: 'Water Monty' })
      expect(button).toHaveAttribute('aria-busy', 'true')
      fireEvent.click(button)
      expect(careLogsSent()).toHaveLength(1)
    })

    it('drops a plant that was being fetched when its care was saved', async () => {
      const { client } = renderHome()
      const link = await screen.findByRole('link', { name: /^Monty,/ })
      let answerPlant: (value: unknown) => void = () => {}
      server['GET /api/v1/plants/1'] = () => new Promise((resolve) => (answerPlant = resolve))
      fireEvent.focus(link)
      answerCareWith(() => ({}))
      fireEvent.click(screen.getByRole('button', { name: 'Water Monty' }))
      await waitFor(() => expect(toast.success).toHaveBeenCalled())

      await act(async () => answerPlant(thirstyMonty))
      expect(client.getQueryData(queryKeys.plants.detail(1))).toBeUndefined()
    })

    it('refreshes and says so when the plant has been deleted elsewhere', async () => {
      renderHome()
      const button = await screen.findByRole('button', { name: 'Water Monty' })
      answerCareWith(() => {
        serve({ plants: [heldFern] })
        throw new NotFoundError()
      })
      button.focus()
      fireEvent.click(button)

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Monty has been deleted, so nothing was logged'))
      await waitFor(() => expect(screen.queryByRole('link', { name: /^Monty,/ })).not.toBeInTheDocument())
      expect(screen.getByRole('heading', { name: 'Balcony' })).toHaveFocus()
    })
  })

  describe("a plant's menu", () => {
    const newMonty: Plant = { ...thirstyMonty, created_at: new Date().toISOString() }
    const newFern: Plant = { ...heldFern, created_at: new Date().toISOString() }
    const menuOf = (plant: string) => screen.findByRole('button', { name: `${plant} actions` })

    async function moveMontyToKitchen() {
      await chooseFromMenu('Monty', 'Edit plant')
      const space = await screen.findByLabelText('Space')
      await userEvent.selectOptions(space, 'Kitchen')
      await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    }

    it('edits the plant it was opened from, and the next one after it, without leaving Home', async () => {
      const { router } = renderHome()
      await chooseFromMenu('Monty', 'Edit plant')
      expect(await screen.findByLabelText(/^Nickname/)).toHaveValue('Monty')
      expect(screen.queryByRole('button', { name: 'Delete plant' })).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(async () => expect(await menuOf('Monty')).toHaveFocus())

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await chooseFromMenu('Fern', 'Edit plant')
      expect(await screen.findByLabelText(/^Nickname/)).toHaveValue('Fern')
      expect(router.state.location.pathname).toBe('/')
    })

    it('puts focus back on the menu of a plant saved in the same room', async () => {
      serve({ plants: [newMonty, newFern] })
      renderHome()
      const renamed = { ...newMonty, nickname: 'Montague' }
      server['PATCH /api/v1/plants/1'] = () => {
        serve({ plants: [renamed, newFern] })
        return renamed
      }
      await chooseFromMenu('Monty', 'Edit plant')
      const nickname = await screen.findByLabelText(/^Nickname/)
      await userEvent.clear(nickname)
      await userEvent.type(nickname, 'Montague{Enter}')

      await waitFor(async () => expect(await menuOf('Montague')).toHaveFocus())
    })

    it('puts focus back on the menu of a plant whose delete was cancelled', async () => {
      serve({ plants: [newMonty, newFern] })
      renderHome()
      await chooseFromMenu('Monty', 'Delete plant')
      await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))

      await waitFor(async () => expect(await menuOf('Monty')).toHaveFocus())
    })

    it('deletes a plant, stays on Home and moves focus to the heading of its room', async () => {
      serve({ plants: [newMonty, newFern] })
      const { router } = renderHome()
      const { key } = router.state.location
      server['DELETE /api/v1/plants/1'] = () => serve({ plants: [newFern] })
      await chooseFromMenu('Monty', 'Delete plant')
      await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))

      await waitFor(() => expect(screen.queryByRole('link', { name: /^Monty,/ })).not.toBeInTheDocument())
      await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Balcony' })).toHaveFocus())
      expect(router.state.location.key).toBe(key)
    })

    it("moves focus to the heading of its room when the room's last plant is deleted", async () => {
      serve({ plants: [newMonty] })
      renderHome()
      server['DELETE /api/v1/plants/1'] = () => serve({ plants: [] })
      await chooseFromMenu('Monty', 'Delete plant')
      await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))

      await waitFor(() => expect(screen.queryByRole('link', { name: /^Monty,/ })).not.toBeInTheDocument())
      await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Balcony' })).toHaveFocus())
    })

    it.each([
      ['one of several', [newMonty, newFern]],
      ['the only one in its room', [newMonty]],
    ])('moves a plant that was %s, and focus with it', async (_case, plants) => {
      serve({ plants })
      renderHome()
      const moved = { ...newMonty, space_id: 1 }
      server['PATCH /api/v1/plants/1'] = () => {
        serve({ plants: [moved, ...plants.slice(1)] })
        return moved
      }
      await moveMontyToKitchen()

      const kitchenRoom = screen.getByRole('region', { name: 'Kitchen' })
      await waitFor(() => expect(within(kitchenRoom).getByRole('button', { name: 'Monty actions' })).toHaveFocus())
      await waitFor(() => expect(screen.getAllByRole('link', { name: /^Monty,/ })).toHaveLength(1))
      expect(within(kitchenRoom).getByRole('button', { name: 'Monty actions' })).toHaveFocus()
    })

    it('follows a plant the list had already moved when the save was answered', async () => {
      serve({ plants: [newMonty, newFern] })
      const { client } = renderHome()
      const moved = { ...newMonty, space_id: 1 }
      let answer: (plant: Plant) => void = () => {}
      server['PATCH /api/v1/plants/1'] = () => {
        serve({ plants: [moved, newFern] })
        return new Promise((resolve) => (answer = resolve))
      }
      await moveMontyToKitchen()
      await act(() => client.invalidateQueries({ queryKey: queryKeys.plants.all }))
      const kitchenRoom = screen.getByRole('region', { name: 'Kitchen' })
      await within(kitchenRoom).findByRole('link', { name: /^Monty,/ })

      await act(async () => answer(moved))
      await waitFor(() => expect(within(kitchenRoom).getByRole('button', { name: 'Monty actions' })).toHaveFocus())
    })

    it('a slow save closes its own form only, not one opened since', async () => {
      serve({ plants: [newMonty, newFern] })
      renderHome()
      let answer: (plant: Plant) => void = () => {}
      server['PATCH /api/v1/plants/1'] = () => new Promise((resolve) => (answer = resolve))
      await moveMontyToKitchen()
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await chooseFromMenu('Fern', 'Edit plant')
      const nickname = await screen.findByLabelText(/^Nickname/)
      await userEvent.type(nickname, 'y')

      await act(async () => answer({ ...newMonty, space_id: 1 }))
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Saved Monty'))
      expect(screen.getByLabelText(/^Nickname/)).toHaveValue('Ferny')
      expect(nickname).toHaveFocus()
    })

    it.each([
      ['another room', 'Kitchen actions'],
      ['another plant in the same room', 'Fern actions'],
    ])('leaves focus alone when it has moved on to %s before the plant arrives', async (_case, control) => {
      serve({ plants: [newMonty, newFern] })
      renderHome()
      const moved = { ...newMonty, space_id: 1 }
      let arrive: (plants: Plant[]) => void = () => {}
      server['PATCH /api/v1/plants/1'] = () => {
        server['GET /api/v1/plants'] = () => new Promise((resolve) => (arrive = resolve))
        return moved
      }
      await moveMontyToKitchen()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const elsewhere = screen.getByRole('button', { name: control })
      elsewhere.focus()
      await act(async () => arrive([moved, newFern]))

      const kitchenRoom = screen.getByRole('region', { name: 'Kitchen' })
      expect(await within(kitchenRoom).findByRole('link', { name: /^Monty,/ })).toBeInTheDocument()
      expect(elsewhere).toHaveFocus()
    })

    it('does not follow a plant whose form was dismissed before the save was answered', async () => {
      serve({ plants: [newMonty, newFern] })
      renderHome()
      const moved = { ...newMonty, space_id: 1 }
      let answer: (plant: Plant) => void = () => {}
      server['PATCH /api/v1/plants/1'] = () => new Promise((resolve) => (answer = resolve))
      await moveMontyToKitchen()
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const page = screen.getByRole('main')
      page.focus()
      server['GET /api/v1/plants'] = () => [moved, newFern]
      await act(async () => answer(moved))

      const kitchenRoom = screen.getByRole('region', { name: 'Kitchen' })
      await within(kitchenRoom).findByRole('link', { name: /^Monty,/ })
      expect(page).toHaveFocus()
    })

    it.each([
      ['clicks elsewhere', () => userEvent.click(screen.getByRole('heading', { level: 1 }))],
      ['scrolls with the wheel', async () => fireEvent.wheel(document.body)],
      ['presses a key', () => userEvent.keyboard('{Shift}')],
    ])('stops waiting for the plant once the person %s', async (_case, moveOn) => {
      serve({ plants: [newMonty, newFern] })
      renderHome()
      const moved = { ...newMonty, space_id: 1 }
      let arrive: (plants: Plant[]) => void = () => {}
      server['PATCH /api/v1/plants/1'] = () => {
        server['GET /api/v1/plants'] = () => new Promise((resolve) => (arrive = resolve))
        return moved
      }
      await moveMontyToKitchen()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await moveOn()
      await act(async () => arrive([moved, newFern]))

      const kitchenRoom = screen.getByRole('region', { name: 'Kitchen' })
      await within(kitchenRoom).findByRole('link', { name: /^Monty,/ })
      expect(within(kitchenRoom).getByRole('button', { name: 'Monty actions' })).not.toHaveFocus()
    })

    it('leaves focus on the page for a plant moved on its own page', async () => {
      serve({ plants: [newMonty, newFern] })
      const { router } = renderHome()
      await menuOf('Monty')
      await act(() => router.navigate('/plants/1'))
      const moved = { ...newMonty, space_id: 1 }
      server['PATCH /api/v1/plants/1'] = () => moved
      await userEvent.click(screen.getByRole('button', { name: 'Move to Kitchen' }))
      let arrive: (plants: Plant[]) => void = () => {}
      server['GET /api/v1/plants'] = () => new Promise((resolve) => (arrive = resolve))
      await act(() => router.navigate('/'))

      const page = screen.getByRole('main')
      page.focus()
      expect(
        within(screen.getByRole('region', { name: 'Balcony' })).getByRole('link', { name: /^Monty,/ }),
      ).toBeVisible()
      await act(async () => arrive([moved, newFern]))
      await within(screen.getByRole('region', { name: 'Kitchen' })).findByRole('link', { name: /^Monty,/ })
      expect(page).toHaveFocus()
    })
  })

  describe('rooms', () => {
    it('adds a plant to the room it was asked from, and a space from the headline or under the rooms', async () => {
      renderHome()
      await userEvent.click(await screen.findByRole('button', { name: 'Add a plant to Balcony' }))
      expect(openAddPlant).toHaveBeenCalledWith({ defaultSpaceId: 2 })

      const [besideHeadline, underRooms] = screen.getAllByRole('button', { name: 'Add a space' })
      await userEvent.click(besideHeadline)
      expect(openAddSpace).toHaveBeenCalledTimes(1)
      await userEvent.click(underRooms)
      expect(openAddSpace).toHaveBeenCalledTimes(2)
    })

    it.each([
      ['low', { light_level: 'low' as const }, 'Low light and room to spare.'],
      ['medium', { light_level: 'medium' as const }, 'Medium light and room to spare.'],
      ['bright', { light_level: 'bright' as const }, 'Bright light and room to spare.'],
      ['outdoor', { category: 'outdoor' as const }, 'Open air and room to spare.'],
    ])('describes an empty %s space from its own settings', async (_kind, settings, words) => {
      serve({ plants: [], spaces: [spaceRecord({ id: 1, name: 'Den', ...settings })] })
      renderHome()

      const room = await screen.findByRole('region', { name: 'Den' })
      expect(within(room).getByText(`${words} The first plant to move in gets the best spot.`)).toBeInTheDocument()
      expect(within(room).queryByText('All quiet in here.')).not.toBeInTheDocument()
    })

    it('swaps the empty room for its tiles when the first plant moves in', async () => {
      const { client } = renderHome()
      const room = await screen.findByRole('region', { name: 'Kitchen' })
      const newcomer = plantRecord({ id: 9, nickname: 'Olive', space_id: 1 })
      server['GET /api/v1/plants'] = () => [thirstyMonty, heldFern, newcomer]
      await act(() => client.invalidateQueries({ queryKey: queryKeys.plants.all }))

      expect(await within(room).findByRole('link', { name: /^Olive,/ })).toBeInTheDocument()
      await waitFor(() => expect(within(room).queryByText('No plants in here yet')).not.toBeInTheDocument())
    })

    it('says what the server said about each room when two are archived at once', async () => {
      let refuseKitchen: (error: Error) => void = () => {}
      server['POST /api/v1/spaces/1/archive'] = () => new Promise((_, reject) => (refuseKitchen = reject))
      server['POST /api/v1/spaces/2/archive'] = () => balcony
      renderHome()
      await chooseFromMenu('Kitchen', 'Archive space')
      await chooseFromMenu('Balcony', 'Archive space')
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Balcony archived', expect.anything()))

      await act(async () => refuseKitchen(new ServerError()))
      expect(toast.error).toHaveBeenCalledWith("Couldn't archive Kitchen")
    })

    it('opens Edit on the room it was asked from', async () => {
      server['GET /api/v1/spaces/presets'] = () => []
      renderHome()
      await chooseFromMenu('Kitchen', 'Edit space')

      expect(await screen.findByRole('dialog')).toBeInTheDocument()
      expect(screen.getByLabelText(/^Name/)).toHaveValue('Kitchen')
    })

    it('archives a room, says where it went and moves focus to the heading', async () => {
      renderHome()
      await screen.findByRole('heading', { level: 1 })
      server['POST /api/v1/spaces/1/archive'] = () => {
        serve({ spaces: [balcony], archived: [kitchen] })
        return kitchen
      }
      await chooseFromMenu('Kitchen', 'Archive space')

      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith('Kitchen archived', {
          meta: 'Its history is kept. Restore it from Archived spaces.',
        }),
      )
      await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
    })

    it("shows the server's own words when a room can't be archived, and keeps it", async () => {
      renderHome()
      const refusal = 'This space still has plants. Move or remove them before archiving it.'
      server['POST /api/v1/spaces/2/archive'] = () => {
        throw new ValidationError({ base: refusal })
      }
      await chooseFromMenu('Balcony', 'Archive space')

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith(refusal))
      expect(screen.getByRole('heading', { level: 2, name: 'Balcony' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Balcony actions' })).toHaveFocus()
    })

    it('leaves someone who clicked elsewhere where they are when an archived room goes', async () => {
      renderHome()
      let arrive: (spaces: Space[]) => void = () => {}
      server['POST /api/v1/spaces/1/archive'] = () => {
        server['GET /api/v1/spaces'] = () => new Promise((resolve) => (arrive = resolve))
        return kitchen
      }
      await chooseFromMenu('Kitchen', 'Archive space')
      await waitFor(() => expect(toast.success).toHaveBeenCalled())
      const page = screen.getByRole('main')
      page.focus()
      await act(async () => arrive([balcony]))

      await waitFor(() => expect(screen.queryByRole('region', { name: 'Kitchen' })).not.toBeInTheDocument())
      expect(page).toHaveFocus()
    })

    it('deletes a room and moves focus to the heading', async () => {
      renderHome()
      await screen.findByRole('heading', { level: 1 })
      server['DELETE /api/v1/spaces/1'] = () => serve({ spaces: [balcony] })
      await chooseFromMenu('Kitchen', 'Delete space')
      await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))

      await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
    })

    it('restores a room from the dialog, which closes with the last one, and moves focus to its heading', async () => {
      serve({ spaces: [balcony], archived: [kitchen] })
      renderHome()
      await userEvent.click(await screen.findByRole('button', { name: 'Archived spaces · 1' }))
      server['DELETE /api/v1/spaces/1/archive'] = () => {
        serve({})
        return kitchen
      }
      const dialog = await screen.findByRole('dialog', { name: 'Archived spaces' })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Restore Kitchen' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Kitchen' })).toHaveFocus())
      await waitFor(() => expect(screen.queryByRole('button', { name: /^Archived spaces/ })).not.toBeInTheDocument())
    })
  })

  describe('arriving at a room', () => {
    it('goes to the room in the address once, and to the next one chosen while Home is open', async () => {
      const { client, router } = renderHome('/spaces/1')
      await waitFor(() => expect(screen.getByRole('heading', { name: 'Kitchen' })).toHaveFocus())
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce()

      await act(() => client.invalidateQueries({ queryKey: queryKeys.spaces.all }))
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce()

      await act(() => router.navigate('/spaces/2'))
      expect(screen.getByRole('heading', { name: 'Balcony' })).toHaveFocus()
      await act(() => router.navigate(-1))
      expect(screen.getByRole('heading', { name: 'Kitchen' })).toHaveFocus()
    })

    it.each(['kitchen', '-1', '999', '1.5'])('opens at the top for /spaces/%s', async (value) => {
      renderHome(`/spaces/${value}`)

      expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
      expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
    })
  })

  describe('the house view', () => {
    beforeEach(() => {
      account.home_view = 'house'
    })
    afterEach(() => {
      vi.restoreAllMocks()
      isPresent.value = true
    })

    it('archives a room from its label with no link away, and focus reaches the heading when it was the last', async () => {
      giveWebGL2(true)
      serve({ spaces: [kitchen] })
      renderHome('/')
      await draw()
      server['POST /api/v1/spaces/1/archive'] = () => {
        serve({ spaces: [], plants: [], archived: [kitchen] })
        return kitchen
      }
      await chooseFromMenu('Kitchen', 'Archive space')

      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith('Kitchen archived', { meta: 'Its history is kept.' }),
      )
      const heading = await screen.findByRole('heading', { level: 1, name: /Nobody's moved in/ })
      await waitFor(() => expect(heading).toHaveFocus())
    })

    it("brings the address's plant forward once the house has drawn, hiding the headline and cards", async () => {
      giveWebGL2(true)
      renderHome(`/plants/${thirstyMonty.id}/summary`)
      await draw()
      expect(screen.queryByRole('button', { name: 'Back to the house' })).toBeNull()

      const quickLook = await screen.findByRole('region', { name: 'Monty' })
      expect(quickLook).toHaveTextContent('Monty')
      expect(screen.getByRole('heading', { level: 1 }).closest('[inert]')).not.toBeNull()
      expect(screen.getByRole('complementary', { name: 'This week and milestones' }).closest('[inert]')).not.toBeNull()
    })

    it('brings a plant forward in order: the display elements leave, then the stage moves, then the details arrive; and back the other way', async () => {
      giveWebGL2(true)
      renderHome('/')
      await draw()
      const options = lastStageOptions()
      const shownStage = createStage.mock.results.at(-1)?.value as { focus: ReturnType<typeof vi.fn> }

      act(() => options.onChoosePlant(thirstyMonty.id))
      expect(screen.getByRole('heading', { level: 1 }).closest('[inert]')).not.toBeNull()
      // The display elements take 200ms to leave; the house waits for them.
      await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
      expect(shownStage.focus).not.toHaveBeenCalledWith({ kind: 'plant', plantId: thirstyMonty.id })

      await waitFor(() => expect(shownStage.focus).toHaveBeenCalledWith({ kind: 'plant', plantId: thirstyMonty.id }))
      expect(screen.queryByRole('region', { name: 'Monty' })).toBeNull()
      await screen.findByRole('region', { name: 'Monty' })

      shownStage.focus.mockClear()
      fireEvent.click(screen.getByRole('button', { name: 'Back to the house' }))
      await waitFor(() => expect(shownStage.focus).toHaveBeenCalledWith({ kind: 'house' }))
      expect(screen.getByRole('heading', { level: 1 }).closest('[inert]')).not.toBeNull()

      act(() => options.onHouseWhole())
      expect(screen.getByRole('heading', { level: 1 }).closest('[inert]')).toBeNull()
    })

    it("shows a second plant's details only after its own move, going straight from one plant to another", async () => {
      giveWebGL2(true)
      const { router } = renderHome('/')
      await draw()
      act(() => lastStageOptions().onChoosePlant(thirstyMonty.id))
      await screen.findByRole('region', { name: 'Monty' })

      await act(() => router.navigate(`/plants/${heldFern.id}/summary`))
      expect(screen.queryByRole('region', { name: 'Fern' })).toBeNull()
      expect(await screen.findByRole('region', { name: 'Fern' })).toBeInTheDocument()
    })

    it('starts over when the house goes with a plant forward, so coming back shows the title and cards', async () => {
      giveWebGL2(true)
      const { router } = renderHome('/')
      await draw()
      act(() => lastStageOptions().onChoosePlant(thirstyMonty.id))
      await screen.findByRole('region', { name: 'Monty' })

      await act(() => router.navigate('/?view=simple'))
      await act(() => router.navigate('/'))
      await draw()
      expect(screen.getByRole('heading', { level: 1 }).closest('[inert]')).toBeNull()
    })

    it('lets a plant kept drawn for its visit go when Back comes before the stage moved', async () => {
      giveWebGL2(true)
      const later = [3, 4, 5, 6, 7].map((id) =>
        plantRecord({ id, nickname: `Late ${id}`, space_id: 2, care_due: ['water'], days_until_water: -3 }),
      )
      const resting = plantRecord({ id: 9, nickname: 'Resting', space_id: 2, care_due: ['water'], days_until_water: 0 })
      serve({ plants: [...later, resting] })
      const { router } = renderHome('/')
      await draw()
      expect(screen.queryByRole('button', { name: /^Resting,/ })).toBeNull()

      act(() => lastStageOptions().onChoosePlant(9))
      await screen.findByRole('button', { name: /^Resting,/ })
      await act(() => router.navigate(-1))
      await waitFor(() => expect(screen.queryByRole('button', { name: /^Resting,/ })).toBeNull())
    })

    it('moves focus to the heading once a plant drawn only for its visit is home, its button gone', async () => {
      giveWebGL2(true)
      // Five plants later than Resting fill the room's places, so it is drawn
      // only while it is forward.
      const later = [3, 4, 5, 6, 7].map((id) =>
        plantRecord({ id, nickname: `Late ${id}`, space_id: 2, care_due: ['water'], days_until_water: -3 }),
      )
      const resting = plantRecord({ id: 9, nickname: 'Resting', space_id: 2, care_due: ['water'], days_until_water: 0 })
      serve({ plants: [...later, resting] })
      renderHome('/plants/9/summary')
      await draw()
      const options = lastStageOptions()
      await screen.findByRole('region', { name: 'Resting' })

      fireEvent.click(screen.getByRole('button', { name: 'Back to the house' }))
      await waitFor(() => expect(screen.queryByRole('region', { name: 'Resting' })).toBeNull())
      expect(screen.getByRole('button', { name: /^Resting,/ })).not.toHaveFocus()
      const shownStage = createStage.mock.results.at(-1)?.value as { focus: ReturnType<typeof vi.fn> }
      await waitFor(() => expect(shownStage.focus).toHaveBeenLastCalledWith({ kind: 'house' }))

      act(() => options.onHouseWhole())
      expect(screen.queryByRole('button', { name: /^Resting,/ })).toBeNull()
      expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    })

    it('ignores a plant or a list in the address on the Simple view', async () => {
      account.home_view = 'simple'
      renderHome(`/plants/${thirstyMonty.id}/summary?more=day-overdue`)
      await screen.findByRole('heading', { level: 1 })
      expect(screen.queryByRole('button', { name: 'Back to the house' })).toBeNull()
    })

    it('keeps the list while sliding out to a page whose address asks for none', async () => {
      giveWebGL2(true)
      const { router } = renderHome('/?view=simple')
      await screen.findAllByRole('region')

      isPresent.value = false
      await act(() => router.navigate('/'))

      expect(screen.getAllByRole('region')).toHaveLength(2)
      expect(createStage).not.toHaveBeenCalled()
    })

    it('stays the Simple view for someone who saved it, and loads no 3D code', async () => {
      account.home_view = 'simple'
      giveWebGL2(true)
      renderHome('/')

      expect(await screen.findByRole('heading', { level: 1, name: 'Monty needs you today.' })).toBeInTheDocument()
      expect(screen.getAllByRole('region')).toHaveLength(2)
      expect(screen.queryByRole('img', { name: 'Your house' })).not.toBeInTheDocument()
      expect(createStage).not.toHaveBeenCalled()
    })

    it('draws the house for someone who saved it, with the headline and cards and no room list, its plot the one Add a space', async () => {
      giveWebGL2(true)
      renderHome('/')

      await draw()
      expect(screen.getByRole('img', { name: 'Your house' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 1, name: 'Monty needs you today.' })).toBeInTheDocument()
      expect(screen.getByRole('complementary', { name: 'This week and milestones' })).toBeInTheDocument()
      expect(screen.queryAllByRole('region')).toHaveLength(0)
      const [addSpace, ...others] = screen.getAllByRole('button', { name: 'Add a space' })
      expect(others).toHaveLength(0)
      expect(addSpace.closest('header')).toBeNull()
      await waitFor(() => expect(createStage).toHaveBeenCalledTimes(1))
    })

    it('shows the Simple view when the browser gives no 3D, saying why', async () => {
      giveWebGL2(false)
      renderHome('/')

      await waitFor(() => expect(screen.getAllByRole('region')).toHaveLength(2))
      expect(notice()).toHaveTextContent("The house can't be drawn here.")
      expect(screen.queryByRole('img', { name: 'Your house' })).not.toBeInTheDocument()
    })

    it('keeps the empty state when there are no rooms', async () => {
      giveWebGL2(true)
      serve({ plants: [], spaces: [] })
      renderHome('/')

      expect(await screen.findByRole('heading', { level: 1, name: "Nobody's moved in yet" })).toBeInTheDocument()
      expect(screen.queryByRole('img', { name: 'Your house' })).not.toBeInTheDocument()
    })

    it('puts focus on the heading after the skip link', async () => {
      giveWebGL2(true)
      const { router } = renderHome('/')
      await draw()

      await userEvent.click(screen.getByRole('link', { name: 'Skip the drawing: list rooms and plants' }))
      await waitFor(() => expect(router.state.location.search).toBe('?view=simple'))
      await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
      expect(screen.getAllByRole('region')).toHaveLength(2)

      await userEvent.click(within(notice()).getByRole('button', { name: 'Back to the house' }))
      await waitFor(() => expect(screen.queryAllByRole('region')).toHaveLength(0))
      expect(router.state.location.search).toBe('')
      expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    })

    it("keeps a plant's open form, and what was typed, when the house takes the list's place", async () => {
      giveWebGL2(true)
      const { router } = renderHome('/?view=simple')
      await chooseFromMenu('Monty', 'Edit plant')
      await userEvent.type(await screen.findByLabelText(/^Nickname/), ' the second')
      await act(() => router.navigate('/'))
      await draw()

      expect(screen.queryAllByRole('region')).toHaveLength(0)
      expect(screen.getByLabelText(/^Nickname/)).toHaveValue('Monty the second')
      expect(screen.getByLabelText(/^Nickname/)).toHaveFocus()
    })

    it('draws the plants of an opened room that need nothing too, and lights one with its tile', async () => {
      giveWebGL2(true)
      const { router } = renderHome('/spaces/2')
      await draw()
      act(() => lastStageOptions().onRoomArrived(2))
      const room = await openedRoom('Balcony')
      const shownStage = createStage.mock.results.at(-1)?.value as Record<
        'show' | 'lightPlant',
        ReturnType<typeof vi.fn>
      >
      const drawnNow = () => (shownStage.show.mock.lastCall?.[0] as HouseRoom[]).map(({ plants }) => plants.length)
      expect(drawnNow()).toEqual([0, 2])

      const tiles = within(room).getAllByRole('listitem')
      const lit = () => tiles.map((tile) => tile.getAttribute('data-lit'))
      fireEvent.pointerEnter(tiles[1])
      expect(lit()).toEqual(['false', 'true'])
      expect(shownStage.lightPlant).toHaveBeenLastCalledWith(heldFern.id)

      // Crossing to the drawing: the old side may let go after the new one has lit.
      act(() => lastStageOptions().onPoint({ roomId: null, plantId: thirstyMonty.id }))
      fireEvent.pointerLeave(tiles[1])
      expect(lit()).toEqual(['true', 'false'])

      await act(() => router.navigate('/'))
      await waitFor(() => expect(drawnNow()).toEqual([0, 1]))
      expect(shownStage.lightPlant).toHaveBeenLastCalledWith(null)
    })

    it('does not go to an open room again when its drawing is lost: the reason takes focus', async () => {
      giveWebGL2(true)
      renderHome('/spaces/1')
      await draw()
      act(() => lastStageOptions().onRoomArrived(1))
      await openedRoom('Kitchen')

      act(() => lastStageOptions().onLost())
      await waitFor(() => expect(notice()).toHaveFocus())
      expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
    })

    it('does not go to the room again when a try ends back on the list, in Strict Mode too', async () => {
      const draws = createStage.getMockImplementation()
      onTestFinished(() => void (draws && createStage.mockImplementation(draws)))
      createStage.mockImplementation(() => {
        throw new Error('No drawing')
      })
      giveWebGL2(false)
      renderHome('/spaces/1', { strict: true })
      await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Kitchen' })).toHaveFocus())
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce()

      giveWebGL2(true)
      const before = notice()
      await userEvent.click(within(before).getByRole('button', { name: 'Try the house again' }))
      await waitFor(() => expect(before).not.toBeInTheDocument())
      await waitFor(() => expect(notice()).toBeInTheDocument())
      expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce()
    })

    it('leaves focus on the heading when a try brings the house back at a room already gone to', async () => {
      giveWebGL2(false)
      renderHome('/spaces/1')
      await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Kitchen' })).toHaveFocus())

      giveWebGL2(true)
      await userEvent.click(within(notice()).getByRole('button', { name: 'Try the house again' }))
      await draw()
      await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
      expect(screen.getByRole('button', { name: 'Add a plant to Kitchen' })).not.toHaveFocus()
    })

    describe('a room', () => {
      const houseHeading = () => screen.getByRole('heading', { level: 1, name: /need.? you today/ })
      const focusOfStage = () => (createStage.mock.results.at(-1)?.value as { focus: ReturnType<typeof vi.fn> }).focus

      async function openKitchen() {
        fireEvent.click(screen.getByRole('button', { name: /^Open Kitchen/ }))
        await waitFor(() => expect(focusOfStage()).toHaveBeenLastCalledWith({ kind: 'room', roomId: 1 }))
        act(() => lastStageOptions().onRoomArrived(1))
        return openedRoom('Kitchen')
      }

      it('opens from its name in order, and leaving gives the name its focus back', async () => {
        giveWebGL2(true)
        const { router } = renderHome('/')
        await draw()
        const name = screen.getByRole('button', { name: /^Open Kitchen/ })
        name.focus()
        fireEvent.click(name)
        expect(router.state.location.pathname + router.state.location.search).toBe('/spaces/1')
        expect(houseHeading().closest('[inert]')).not.toBeNull()
        expect(focusOfStage()).not.toHaveBeenCalledWith({ kind: 'room', roomId: 1 })

        await waitFor(() => expect(focusOfStage()).toHaveBeenLastCalledWith({ kind: 'room', roomId: 1 }))
        expect(screen.queryByRole('region', { name: 'Kitchen' })).toBeNull()
        act(() => lastStageOptions().onRoomArrived(1))
        expect(await openedRoom('Kitchen')).toHaveTextContent('No plants in here yet')
        expect(screen.getByRole('button', { name: 'Back to the house' })).toHaveFocus()

        fireEvent.click(screen.getByRole('button', { name: 'Back to the house' }))
        await waitFor(() => expect(focusOfStage()).toHaveBeenLastCalledWith({ kind: 'house' }))
        expect(router.state.location.pathname).toBe('/')
        act(() => lastStageOptions().onHouseWhole())
        expect(houseHeading().closest('[inert]')).toBeNull()
        expect(name).toHaveFocus()
      })

      it('leaves on Escape from the page, and not from a field elsewhere', async () => {
        giveWebGL2(true)
        const { router } = renderHome('/')
        await draw()
        await openKitchen()

        fireEvent.keyDown(document.body, { key: 'Escape' })
        await waitFor(() => expect(router.state.location.pathname).toBe('/'))
      })

      it('from its address waits in its own shape, then shows with focus left on the page', async () => {
        giveWebGL2(true)
        renderHome('/spaces/2')
        expect(screen.getByText("Loading this room's plants…")).toHaveAttribute('role', 'status')
        expect(screen.queryByText('Opening the house…')).toBeNull()

        await draw()
        expect(focusOfStage()).toHaveBeenLastCalledWith({ kind: 'room', roomId: 2 })
        act(() => lastStageOptions().onRoomArrived(2))
        expect(await openedRoom('Balcony')).toHaveTextContent('Monty is waiting on you.')
        expect(screen.queryByText("Loading this room's plants…")).toBeNull()
        expect(document.body).toHaveFocus()
      })

      it('asked for while the house is still opening after signing in waits until it has opened', async () => {
        giveWebGL2(true)
        const { router } = renderHome('/login')
        await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
        await draw('shut')
        await draw()
        await act(() => router.navigate('/spaces/1'))
        await act(() => new Promise((resolve) => setTimeout(resolve, 300)))
        expect(focusOfStage()).not.toHaveBeenCalledWith({ kind: 'room', roomId: 1 })

        act(() => lastStageOptions().onOpened())
        await waitFor(() => expect(focusOfStage()).toHaveBeenLastCalledWith({ kind: 'room', roomId: 1 }))
      })

      it('archived from inside closes to the house, with focus on the heading', async () => {
        giveWebGL2(true)
        const { router } = renderHome('/')
        await draw()
        const details = await openKitchen()
        server['POST /api/v1/spaces/1/archive'] = () => {
          serve({ spaces: [balcony] })
          return kitchen
        }
        await userEvent.click(within(details).getByRole('button', { name: 'Kitchen actions' }))
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Archive space' }))

        await waitFor(() => expect(router.state.location.pathname).toBe('/'))
        await waitFor(() => expect(focusOfStage()).toHaveBeenLastCalledWith({ kind: 'house' }))
        act(() => lastStageOptions().onHouseWhole())
        await waitFor(() => expect(houseHeading()).toHaveFocus())
      })

      it('sends the list to the same room, and the way back from it returns there', async () => {
        giveWebGL2(true)
        const { router } = renderHome('/')
        await draw()
        await openKitchen()

        await userEvent.click(screen.getByRole('link', { name: /^Skip the drawing/ }))
        await waitFor(() =>
          expect(router.state.location.pathname + router.state.location.search).toBe('/spaces/1?view=simple'),
        )
        await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Kitchen' })).toHaveFocus())

        await userEvent.click(within(notice()).getByRole('button', { name: 'Back to the house' }))
        await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe('/spaces/1'))
      })
    })

    it('closes the notice up, rather than dropping it, once the Simple view is the one saved', async () => {
      giveWebGL2(true)
      const { router } = renderHome('/?view=simple')
      await screen.findAllByRole('region')
      const shown = notice()

      account.home_view = 'simple'
      await act(() => router.navigate('/?view=simple&again=1'))
      expect(shown).toBeInTheDocument()
      await waitFor(() => expect(shown).not.toBeInTheDocument())
    })

    it('counts the title and cards as shared by both views only where they are drawn', async () => {
      giveWebGL2(true)
      serve({ plants: [], spaces: [] })
      renderHome('/')
      await screen.findByRole('heading', { level: 1, name: "Nobody's moved in yet" })

      expect(document.querySelector('.home-cards')).toBeNull()
      expect(document.querySelector('.home-title')).toBeNull()
    })

    it('holds the title and cards in sight from an open house', async () => {
      giveWebGL2(true)
      renderHome('/')
      await draw()

      expect(document.querySelector('.home-cards')).toContainElement(
        screen.getByRole('complementary', { name: 'This week and milestones' }),
      )
      expect(document.querySelector('.home-title')).toContainElement(screen.getByRole('heading', { level: 1 }))
    })

    it('has nothing to say on the Simple view for someone who saved it', async () => {
      account.home_view = 'simple'
      giveWebGL2(false)
      renderHome('/?view=simple')

      await screen.findAllByRole('region')
      expect(screen.queryByText(/Your home view is still set to House/)).not.toBeInTheDocument()
    })

    it('keeps quiet while the lists load or have failed', async () => {
      giveWebGL2(false)
      server['GET /api/v1/plants'] = () => {
        throw new ServerError()
      }
      renderHome('/')

      expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
      expect(screen.queryByText(/Your home view is still set to House/)).not.toBeInTheDocument()
    })

    it('puts focus on the notice when the drawing is lost under someone, and leaves it alone elsewhere', async () => {
      giveWebGL2(true)
      renderHome('/')
      await draw()
      act(() => screen.getByRole('button', { name: 'Turn left' }).focus())

      act(() => lastStageOptions().onLost())
      await waitFor(() => expect(notice()).toHaveFocus())
      expect(notice()).toHaveTextContent('The house stopped drawing.')
      expect(screen.getAllByRole('region')).toHaveLength(2)
    })

    it('goes back to the house from the notice once it can be drawn, focus on the heading', async () => {
      giveWebGL2(false)
      renderHome('/')
      await screen.findAllByRole('region')

      giveWebGL2(true)
      await userEvent.click(within(notice()).getByRole('button', { name: 'Try the house again' }))
      await draw()
      expect(screen.getByRole('img', { name: 'Your house' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    })

    it('stays on the list and says so when the house still cannot be drawn', async () => {
      giveWebGL2(false)
      renderHome('/')
      await screen.findAllByRole('region')

      await userEvent.click(within(notice()).getByRole('button', { name: 'Try the house again' }))
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The house still can't be drawn here."))
      expect(within(notice()).getByRole('button', { name: 'Try the house again' })).toHaveFocus()
      expect(createStage).not.toHaveBeenCalled()
    })

    it('changes view through the browser’s own transition where it has one', async () => {
      giveWebGL2(true)
      const startViewTransition = vi.fn((change: () => void) => {
        change()
        return { ready: Promise.reject(new Error('another began')) }
      })
      Object.assign(document, { startViewTransition })
      const { router } = renderHome('/')
      await draw()
      expect(startViewTransition).not.toHaveBeenCalled()

      await act(() => router.navigate('/?view=simple'))
      expect(startViewTransition).toHaveBeenCalledOnce()
      expect(screen.getAllByRole('region')).toHaveLength(2)
      Reflect.deleteProperty(document, 'startViewTransition')
    })
  })

  describe('the shut house', () => {
    beforeEach(() => {
      account.home_view = 'house'
      giveWebGL2(true)
    })
    afterEach(() => {
      vi.restoreAllMocks()
    })

    const canvas = () => document.querySelector('canvas')
    const picture = () => document.querySelector('img[src*="/plants/house-"]')
    const invitation = () => screen.queryByRole('heading', { level: 1, name: "Nobody's moved in yet" })

    function shownStage() {
      return createStage.mock.results.at(-1)?.value as Record<'stand' | 'show' | 'placeShut', ReturnType<typeof vi.fn>>
    }

    function serveLater(path: string) {
      const answer = server[path]
      let release = () => {}
      const gate = new Promise<void>((resolve) => (release = resolve))
      server[path] = () => gate.then(answer)
      return () => act(async () => release())
    }

    it('keeps one canvas from loading to open, and to shut once the last room goes', async () => {
      serve({ plants: [], spaces: [kitchen] })
      const letListsIn = serveLater('GET /api/v1/spaces')
      renderHome('/')
      const loadingCanvas = canvas()
      expect(loadingCanvas).not.toBeNull()
      expect(screen.getByText('Opening the house…')).toHaveAttribute('role', 'status')
      expect(screen.getByText('Opening the house…')).not.toContainElement(loadingCanvas)

      await letListsIn()
      await draw()
      await waitFor(() => expect(screen.queryByText('Opening the house…')).not.toBeInTheDocument())
      expect(canvas()).toBe(loadingCanvas)

      server['POST /api/v1/spaces/1/archive'] = () => {
        serve({ spaces: [], plants: [], archived: [kitchen] })
        return kitchen
      }
      await chooseFromMenu('Kitchen', 'Archive space')
      await waitFor(() => expect(invitation()).toBeInTheDocument())
      expect(shownStage().stand).toHaveBeenLastCalledWith('shut-lit')
      expect(canvas()).toBe(loadingCanvas)
      expect(createStage).toHaveBeenCalledTimes(1)
    })

    it('stands dark when the lists fail, and one Try again asks for both, on the same canvas', async () => {
      server['GET /api/v1/plants'] = () => {
        throw new ServerError()
      }
      server['GET /api/v1/spaces'] = () => {
        throw new ServerError()
      }
      renderHome('/')
      expect(await screen.findByRole('heading', { level: 1, name: 'The house would not open' })).toBeInTheDocument()
      expect(picture()).toHaveAttribute('src', expect.stringContaining('house-unlit'))
      await draw('shut')
      expect(shownStage().stand).toHaveBeenLastCalledWith('shut-unlit')
      const failedCanvas = canvas()
      const retry = screen.getByRole('button', { name: 'Try again' })
      await waitFor(() => expect(retry).toHaveFocus())

      serve({})
      vi.mocked(request).mockClear()
      await userEvent.click(retry)
      await waitFor(() => expect(shownStage().stand).toHaveBeenLastCalledWith('open'))
      const asked = vi.mocked(request).mock.calls.map(([path]) => path)
      expect(asked).toEqual(expect.arrayContaining(['/api/v1/plants', '/api/v1/spaces']))
      expect(canvas()).toBe(failedCanvas)
      await draw()
      expect(await screen.findByRole('heading', { level: 1, name: 'Monty needs you today.' })).toHaveFocus()
    })

    it('asks for the drawing again too, when that had failed as well as the lists', async () => {
      giveWebGL2(false)
      server['GET /api/v1/plants'] = () => {
        throw new ServerError()
      }
      renderHome('/')
      const retry = await screen.findByRole('button', { name: 'Try again' })
      await waitFor(() => expect(canvas()).toBeNull())

      serve({})
      giveWebGL2(true)
      await userEvent.click(retry)
      await draw()
      expect(screen.getByRole('img', { name: 'Your house' })).toBeInTheDocument()
    })

    it('shows the picture until the drawing has faded in over it', async () => {
      serve({ plants: [], spaces: [] })
      renderHome('/')
      await waitFor(() => expect(invitation()).toBeInTheDocument())
      expect(picture()).toHaveAttribute('src', expect.stringContaining('house-lit'))

      await draw('shut')
      expect(picture()).not.toBeNull()
      await waitFor(() => expect(picture()).toBeNull())
      expect(invitation()).toBeInTheDocument()
    })

    it('opens for someone who has just signed in, only once the lists are in', async () => {
      const letListsIn = serveLater('GET /api/v1/plants')
      renderHome('/login')
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
      await draw('shut')
      expect(shownStage().stand).toHaveBeenLastCalledWith('shut-lit')
      expect(screen.getByText('Opening the house…')).toBeInTheDocument()
      expect(invitation()).not.toBeInTheDocument()

      await letListsIn()
      await waitFor(() => expect(shownStage().stand).toHaveBeenLastCalledWith('opening'))
      await draw('house')
      expect(await screen.findByRole('heading', { level: 1, name: 'Monty needs you today.' })).toBeInTheDocument()
      expect(screen.queryByRole('img', { name: 'Your house' })).not.toBeInTheDocument()

      act(() => lastStageOptions().onOpened())
      expect(shownStage().stand).toHaveBeenLastCalledWith('open')
      expect(screen.getByRole('img', { name: 'Your house' })).toBeInTheDocument()
    })

    it('lines the drawing up again for someone arriving to no rooms, as the words move it', async () => {
      serve({ plants: [], spaces: [] })
      const letListsIn = serveLater('GET /api/v1/spaces')
      renderHome('/login')
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
      await draw('shut')
      shownStage().placeShut.mockClear()

      await letListsIn()
      await waitFor(() => expect(invitation()).toBeInTheDocument())
      expect(shownStage().placeShut).toHaveBeenCalled()
      expect(shownStage().stand).toHaveBeenLastCalledWith('shut-lit')
    })

    it('leaves nothing loading beside a failed arrival, and focuses the heading once it has opened', async () => {
      server['GET /api/v1/spaces'] = () => {
        throw new ServerError()
      }
      renderHome('/login')
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
      await draw('shut')
      const retry = await screen.findByRole('button', { name: 'Try again' })
      expect(screen.queryByText('Opening the house…')).not.toBeInTheDocument()
      await waitFor(() => expect(document.querySelector('aside')).toBeNull())
      await waitFor(() => expect(retry).toHaveFocus())

      serve({})
      await userEvent.click(retry)
      await waitFor(() => expect(shownStage().stand).toHaveBeenLastCalledWith('opening'))
      await draw('house')
      await waitFor(() =>
        expect(screen.getByRole('heading', { level: 1, name: 'Monty needs you today.' })).toHaveFocus(),
      )
    })

    it('does not open the archived spaces again for someone who left them open and came back', async () => {
      serve({ plants: [], spaces: [], archived: [kitchen] })
      const { router } = renderHome('/')
      await userEvent.click(await screen.findByRole('button', { name: 'Archived spaces · 1' }))
      await screen.findByRole('dialog', { name: 'Archived spaces' })

      await act(() => router.navigate('/?view=simple'))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await act(() => router.navigate('/'))
      await waitFor(() => expect(canvas()).not.toBeNull())
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('opens for a room restored from the archived spaces, once their dialog has closed', async () => {
      const study = spaceRecord({ id: 3, name: 'Study' })
      serve({ plants: [], spaces: [], archived: [kitchen, study] })
      renderHome('/')
      await draw('shut')
      await userEvent.click(await screen.findByRole('button', { name: 'Archived spaces · 2' }))
      const dialog = await screen.findByRole('dialog', { name: 'Archived spaces' })
      server['DELETE /api/v1/spaces/1/archive'] = () => {
        serve({ plants: [], spaces: [kitchen], archived: [study] })
        return kitchen
      }

      await userEvent.click(within(dialog).getByRole('button', { name: 'Restore Kitchen' }))
      await waitFor(() => expect(shownStage().show.mock.lastCall?.[0]).toHaveLength(1))
      expect(dialog).toBeInTheDocument()
      expect(shownStage().stand).not.toHaveBeenCalledWith('opening')

      await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }))
      await waitFor(() => expect(shownStage().stand).toHaveBeenLastCalledWith('opening'))
      await waitFor(() => expect(dialog).not.toBeInTheDocument())
      await draw('house')
      act(() => lastStageOptions().onOpened())
      await waitFor(() => expect(screen.getByRole('button', { name: 'Add a plant to Kitchen' })).toHaveFocus())
    })
  })
})
