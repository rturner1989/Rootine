import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter, createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { useSearchQueryParam } from '../../src/hooks/useSearchQueryParam'

function SearchPage() {
  const { query, settledQuery, setQuery } = useSearchQueryParam()
  return (
    <>
      <input aria-label="Search" value={query} onChange={(event) => setQuery(event.target.value)} />
      <span data-testid="settled">{settledQuery}</span>
    </>
  )
}

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/find', element: <SearchPage /> },
      { path: '/species', element: <p>Species page</p> },
    ],
    { initialEntries: ['/species', path], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

const field = () => screen.getByRole('textbox', { name: 'Search' })

describe('useSearchQueryParam', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('writes the address once typing pauses, without adding a history entry', async () => {
    const router = renderAt('/find')
    await userEvent.type(field(), 'fern')
    expect(field()).toHaveValue('fern')
    expect(router.state.location.search).toBe('')
    expect(screen.getByTestId('settled')).toBeEmptyDOMElement()

    await waitFor(() => expect(router.state.location.search).toBe('?q=fern'))
    expect(screen.getByTestId('settled')).toHaveTextContent('fern')

    await act(() => router.navigate(-1))
    expect(router.state.location.pathname).toBe('/species')
  })

  it('has the search again after Back from another page', async () => {
    const router = renderAt('/find?q=fern')
    await act(() => router.navigate('/species'))
    await act(() => router.navigate(-1))

    expect(field()).toHaveValue('fern')
  })

  it('takes the search from a link that lands on the same page', async () => {
    const router = renderAt('/find?q=fern')
    await act(() => router.navigate('/find?q=palm'))

    expect(field()).toHaveValue('palm')
  })

  it('leaves the next page’s address alone when left mid-word', async () => {
    const router = renderAt('/find')
    await userEvent.type(field(), 'fer')
    await act(() => router.navigate('/species'))
    await act(() => new Promise((resolve) => setTimeout(resolve, 350)))

    expect(router.state.location.search).toBe('')
  })

  it('does not undo a navigation that has not rendered yet', async () => {
    window.history.replaceState(null, '', '/find')
    render(
      <BrowserRouter>
        <SearchPage />
      </BrowserRouter>,
    )
    await userEvent.type(field(), 'fern')
    window.history.pushState(null, '', '/species')
    await act(() => new Promise((resolve) => setTimeout(resolve, 350)))

    expect(window.location.pathname).toBe('/species')
  })
})
