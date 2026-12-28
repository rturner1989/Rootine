import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PlantPicture from '../../../src/components/home/PlantPicture'
import type { HealthState } from '../../../src/types/plant'
import { plantRecord, speciesRecord } from '../../helpers/records'

const species = speciesRecord({ shape: 'tree', personality: 'needy' })

// jsdom never loads an image, so each preload waits here until a test settles it.
const preloads: FakeImage[] = []
class FakeImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  src = ''

  constructor() {
    preloads.push(this)
  }
}

function settle(outcome: 'load' | 'error') {
  const preload = preloads.at(-1)
  act(() => {
    if (outcome === 'load') preload?.onload?.()
    else preload?.onerror?.()
  })
}

function plantIn(healthState: HealthState) {
  return <PlantPicture plant={plantRecord({ health_state: healthState, species })} />
}

function sources(container: HTMLElement) {
  return [...container.querySelectorAll('img')].map((image) => image.getAttribute('src'))
}

beforeEach(() => {
  preloads.length = 0
  vi.stubGlobal('Image', FakeImage)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('PlantPicture', () => {
  it("shows the plant's picture as decoration", () => {
    const { container } = render(plantIn('thirsty'))
    const image = container.querySelector('img')

    expect(image?.getAttribute('src')).toMatch(/^\/plants\/tree-thirsty-needy\.webp\?v=/)
    expect(image).toHaveAttribute('alt', '')
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  })

  it('keeps the old picture until the new one has loaded, then swaps to it', async () => {
    const { container, rerender } = render(plantIn('thirsty'))

    rerender(plantIn('thriving'))
    expect(sources(container)).toEqual([expect.stringMatching(/tree-thirsty-needy/)])

    settle('load')
    await expect.poll(() => sources(container)).toEqual([expect.stringMatching(/tree-thriving\.webp/)])
  })

  it('hides a failed picture at once and keeps its box', () => {
    const { container } = render(plantIn('thirsty'))

    act(() => {
      fireEvent.error(container.querySelector('img') as HTMLImageElement)
    })

    expect(container.querySelector('img')).toHaveClass('invisible')
    expect(container.firstElementChild).toHaveClass('w-[90px]', 'h-[105px]')
  })

  it("shows the next state's picture after one failed", async () => {
    const { container, rerender } = render(plantIn('thirsty'))
    act(() => {
      fireEvent.error(container.querySelector('img') as HTMLImageElement)
    })

    rerender(plantIn('thriving'))
    settle('load')

    await expect.poll(() => sources(container)).toEqual([expect.stringMatching(/tree-thriving\.webp/)])
    expect(container.querySelector('img')).not.toHaveClass('invisible')
  })

  it('shows a picture that failed once when its state comes back and it loads', async () => {
    const { container, rerender } = render(plantIn('thirsty'))
    act(() => {
      fireEvent.error(container.querySelector('img') as HTMLImageElement)
    })
    rerender(plantIn('thriving'))
    settle('load')

    rerender(plantIn('thirsty'))
    settle('load')

    await expect.poll(() => sources(container)).toEqual([expect.stringMatching(/tree-thirsty-needy/)])
    expect(container.querySelector('img')).not.toHaveClass('invisible')
  })

  it('ends on the last state when it changes twice, even if the first preload lands late', async () => {
    const { container, rerender } = render(plantIn('struggling'))

    rerender(plantIn('thirsty'))
    const slow = preloads.at(-1)
    rerender(plantIn('thriving'))
    settle('load')
    act(() => {
      slow?.onload?.()
    })

    await expect.poll(() => sources(container)).toEqual([expect.stringMatching(/tree-thriving\.webp/)])
  })

  it('stays on the shown picture when the state comes back before its preload settles', () => {
    const { container, rerender } = render(plantIn('struggling'))

    rerender(plantIn('thirsty'))
    const abandoned = preloads.at(-1)
    rerender(plantIn('struggling'))
    act(() => {
      abandoned?.onload?.()
    })

    expect(sources(container)).toEqual([expect.stringMatching(/tree-struggling-needy/)])
  })

  it('keeps a failed replacement hidden when the picture fading out loads late', async () => {
    const { container, rerender } = render(plantIn('thirsty'))
    const fading = container.querySelector('img') as HTMLImageElement

    rerender(plantIn('struggling'))
    settle('error')
    act(() => {
      fireEvent.load(fading)
    })

    await expect.poll(() => sources(container)).toEqual([expect.stringMatching(/tree-struggling-needy/)])
    expect(container.querySelector('img')).toHaveClass('invisible')
  })

  it('hides a new picture whose preload fails', async () => {
    const { container, rerender } = render(plantIn('thirsty'))

    rerender(plantIn('struggling'))
    settle('error')

    await expect.poll(() => sources(container)).toEqual([expect.stringMatching(/tree-struggling-needy/)])
    expect(container.querySelector('img')).toHaveClass('invisible')
  })
})
