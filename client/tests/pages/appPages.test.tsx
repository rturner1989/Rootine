import { act, render, screen } from '@testing-library/react'
import { Suspense, useState } from 'react'
import { describe, expect, it } from 'vitest'
import { lazyPage, preloadAppPages } from '../../src/pages/appPages'

function Counter() {
  const [count, setCount] = useState(0)
  return (
    <button type="button" onClick={() => setCount((current) => current + 1)}>
      clicked {count}
    </button>
  )
}

describe('preloadAppPages', () => {
  it('fetches every signed-in page module', async () => {
    const results = (await preloadAppPages()) as PromiseSettledResult<unknown>[]

    expect(results).toHaveLength(7)
    expect(results.every((result) => result.status === 'fulfilled')).toBe(true)
  })
})

describe('lazyPage', () => {
  // React.lazy suspends on first render even when its code is already loaded,
  // which flashed the route fallback for a frame on every first visit.
  it('renders a preloaded page straight away, without suspending', async () => {
    const Page = lazyPage(() => Promise.resolve({ default: () => <p>Loaded page</p> }))
    await Page.preload()

    render(
      <Suspense fallback={<p>Fallback</p>}>
        <Page />
      </Suspense>,
    )

    expect(screen.getByText('Loaded page')).toBeInTheDocument()
    expect(screen.queryByText('Fallback')).not.toBeInTheDocument()
  })

  it('suspends a page whose code has not arrived, then shows it', async () => {
    const Page = lazyPage(() => Promise.resolve({ default: () => <p>Late page</p> }))

    render(
      <Suspense fallback={<p>Fallback</p>}>
        <Page />
      </Suspense>,
    )

    expect(screen.getByText('Fallback')).toBeInTheDocument()
    expect(await screen.findByText('Late page')).toBeInTheDocument()
  })

  // Switching from the lazy wrapper to the direct component mid-life would be
  // a different element type, so React would remount the page and drop state.
  it('keeps a page mounted when its code arrives after the first render', async () => {
    const Page = lazyPage(() => Promise.resolve({ default: Counter }))
    const { rerender } = render(
      <Suspense fallback={<p>Fallback</p>}>
        <Page />
      </Suspense>,
    )
    const button = await screen.findByRole('button')
    act(() => button.click())

    rerender(
      <Suspense fallback={<p>Fallback</p>}>
        <Page />
      </Suspense>,
    )

    expect(screen.getByRole('button')).toHaveTextContent('clicked 1')
  })
})
