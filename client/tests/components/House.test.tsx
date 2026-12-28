import { render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import House from '../../src/components/House'
import type { HouseRoom } from '../../src/utils/house'

const { createStage, stage } = vi.hoisted(() => {
  const stage = { show: vi.fn(), clearLeft: vi.fn(), destroy: vi.fn() }
  return { stage, createStage: vi.fn(() => stage) }
})
vi.mock('../../src/scene/stage', () => ({ createStage }))

const ROOMS: HouseRoom[] = [{ id: 1, kind: 'living', outdoor: false, plants: [] }]

function renderHouse(onFailed = vi.fn()) {
  const router = createMemoryRouter([
    { path: '/', element: <House rooms={ROOMS} clearLeft={360} onFailed={onFailed} /> },
  ])
  return { ...render(<RouterProvider router={router} />), onFailed }
}

function giveWebGL2(hasIt: boolean) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((kind: string) =>
    kind === 'webgl2' && hasIt
      ? ({ getExtension: () => null } as unknown as WebGL2RenderingContext)
      : null) as HTMLCanvasElement['getContext'])
}

afterEach(() => {
  vi.restoreAllMocks()
  createStage.mockClear()
  stage.show.mockClear()
  stage.destroy.mockClear()
})

describe('House', () => {
  it('without 3D, reports the failure and never loads the scene', () => {
    giveWebGL2(false)
    const { onFailed } = renderHouse()

    expect(onFailed).toHaveBeenCalledTimes(1)
    expect(createStage).not.toHaveBeenCalled()
  })

  it('creates the stage on its canvas, shows the rooms, and destroys it on leaving', async () => {
    giveWebGL2(true)
    const { unmount } = renderHouse()

    await waitFor(() => expect(createStage).toHaveBeenCalledTimes(1))
    expect(stage.clearLeft).toHaveBeenCalledWith(360)
    expect(stage.show).toHaveBeenCalledWith(ROOMS)
    unmount()
    expect(stage.destroy).toHaveBeenCalledTimes(1)
  })

  it('reports a renderer that will not start as a failure', async () => {
    giveWebGL2(true)
    createStage.mockImplementationOnce(() => {
      throw new Error('no context')
    })
    const { onFailed } = renderHouse()

    await waitFor(() => expect(onFailed).toHaveBeenCalledTimes(1))
  })

  it('lets go of the context it checked 3D with', async () => {
    const loseContext = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((kind: string) =>
      kind === 'webgl2'
        ? { getExtension: () => ({ loseContext }) }
        : null) as unknown as HTMLCanvasElement['getContext'])
    renderHouse()

    expect(loseContext).toHaveBeenCalled()
    await waitFor(() => expect(createStage).toHaveBeenCalled())
  })

  it('exposes the drawing as one image that takes no focus, after a skip link to the list', () => {
    giveWebGL2(false)
    renderHouse()

    const drawing = screen.getByRole('img', { name: 'Your house' })
    expect(drawing.tabIndex).toBe(-1)
    expect(screen.getByRole('link', { name: 'Skip the drawing: list rooms and plants' })).toHaveAttribute('href', '/')
  })
})
