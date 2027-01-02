import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../../src/api/client'
import SearchDialog from '../../../src/components/search/SearchDialog'
import { AddPlantProvider } from '../../../src/context/AddPlantContext'
import { AddSpaceProvider } from '../../../src/context/AddSpaceContext'
import { SearchDialogProvider } from '../../../src/context/SearchDialogContext'
import { useAddPlant } from '../../../src/hooks/useAddPlant'
import { useAddSpace } from '../../../src/hooks/useAddSpace'
import { useSearchDialog } from '../../../src/hooks/useSearchDialog'
import type { Species } from '../../../src/types/species'
import { plantRecord, spaceRecord, speciesRecord } from '../../helpers/records'

vi.mock('../../../src/api/client', () => ({ request: vi.fn() }))

const mockedRequest = vi.mocked(request)

function serve({ species = async () => [] as Species[], plantsFail = false } = {}) {
  mockedRequest.mockImplementation(async (url) => {
    const path = String(url)
    if (path === '/api/v1/spaces') return [spaceRecord({ id: 3 })]
    if (path.startsWith('/api/v1/species?')) return species()
    if (plantsFail) throw new Error('down')
    return [
      plantRecord({ id: 7, nickname: 'Monty', care_due: ['water'], days_until_water: -2 }),
      plantRecord({ id: 8, nickname: 'Fernando', species: null }),
    ]
  })
}

function Page() {
  const { open } = useSearchDialog()
  const { isOpen: isAddPlantOpen } = useAddPlant()
  const { isOpen: isAddSpaceOpen } = useAddSpace()
  const { pathname, search } = useLocation()
  const openOnSlash = (event: { key: string }) => event.key === '/' && open()
  return (
    <>
      <button type="button" onClick={open}>
        Open search
      </button>
      <input aria-label="Page field" onKeyDown={openOnSlash} />
      <p data-testid="address">{pathname + search}</p>
      {isAddPlantOpen && <p>Add a plant is open</p>}
      {isAddSpaceOpen && <p>Add a space is open</p>}
    </>
  )
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AddPlantProvider>
          <AddSpaceProvider>
            <SearchDialogProvider>
              <Page />
              <SearchDialog />
            </SearchDialogProvider>
          </AddSpaceProvider>
        </AddPlantProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function openSearch() {
  renderPage()
  await userEvent.click(screen.getByRole('button', { name: 'Open search' }))
  await screen.findByRole('option', { name: /Monty|Couldn't load plants/ })
  return screen.getByRole('combobox')
}

function highlightedName() {
  const id = screen.getByRole('combobox').getAttribute('aria-activedescendant')
  return id ? document.getElementById(id)?.textContent : null
}

describe('SearchDialog', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
    mockedRequest.mockReset()
    serve()
  })

  it('opens with focus in the field and says how many results there are', async () => {
    const field = await openSearch()

    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('aria-controls', screen.getByRole('listbox').id)
    expect(screen.getByRole('status')).toHaveTextContent('9 results')
    expect(within(screen.getByRole('group', { name: 'Plants' })).getAllByRole('option')).toHaveLength(2)
  })

  it('moves through the results across groups, stops at the ends and opens the highlighted one', async () => {
    const field = await openSearch()

    await userEvent.keyboard('{ArrowUp}')
    expect(highlightedName()).toBeNull()

    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(highlightedName()).toBe('HomePage')
    await userEvent.keyboard('{ArrowUp}')
    expect(highlightedName()).toContain('Fernando')
    await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}')
    expect(highlightedName()).toContain('Monty')
    await userEvent.keyboard('{ArrowDown>20/}')
    expect(highlightedName()).toContain('Add a space')
    expect(field).toHaveFocus()

    await userEvent.keyboard('{ArrowUp>8/}{Enter}')
    expect(screen.getByTestId('address')).toHaveTextContent('/plants/7')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('scrolls each highlighted row into view, and nothing on opening or typing', async () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    await openSearch()
    expect(scrollIntoView).not.toHaveBeenCalled()

    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    const [monty, fernando] = screen.getAllByRole('option')
    expect(scrollIntoView.mock.contexts).toEqual([monty, fernando])
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest' })

    await userEvent.keyboard('fern')
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
  })

  it('opens the top result on Enter once something is typed, and nothing before', async () => {
    await openSearch()

    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await userEvent.keyboard('fernan{Enter}')
    expect(screen.getByTestId('address')).toHaveTextContent('/plants/8')
  })

  it('waits for the best match when Enter comes before the answer', async () => {
    let answer: (species: Species[]) => void = () => {}
    serve({ species: () => new Promise((resolve) => (answer = resolve)) })
    await openSearch()

    await userEvent.keyboard('bost{Enter}')
    await waitFor(() =>
      expect(mockedRequest).toHaveBeenCalledWith(expect.stringContaining('q=bost&'), expect.anything()),
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    answer([speciesRecord({ id: 5, common_name: 'Boston Fern' })])
    await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('/encyclopedia/species/5'))
  })

  it.each([
    ['journal', '/journal'],
    ['zzz', '/encyclopedia?q=zzz'],
  ])('Enter on "%s" goes to %s: searching all species only when nothing matches', async (query, address) => {
    await openSearch()
    await userEvent.keyboard(`${query}{Enter}`)

    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe(address))
  })

  it('waits for species on an early Enter even when the plants failed to load', async () => {
    serve({ plantsFail: true, species: async () => [speciesRecord({ id: 5, common_name: 'Boston Fern' })] })
    await openSearch()

    await userEvent.keyboard('boston{Enter}')
    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe('/encyclopedia/species/5'))
  })

  it('searches all species when nothing matches and the plants failed to load', async () => {
    serve({ plantsFail: true })
    await openSearch()

    await userEvent.keyboard('zzz{Enter}')
    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe('/encyclopedia?q=zzz'))
  })

  it('forgets an early Enter when the text changes', async () => {
    serve({ species: async () => [speciesRecord({ id: 5, common_name: 'Boston Fern' })] })
    await openSearch()

    await userEvent.keyboard('bos{Enter}t')
    expect(await screen.findByRole('option', { name: /Boston Fern/ })).toBeInTheDocument()
    expect(screen.getByTestId('address').textContent).toBe('/')
  })

  it('keeps Tab inside the dialog, and off the results', async () => {
    const field = await openSearch()

    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Close Search everything' })).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(field).toHaveFocus()
  })

  it.each([
    ['while it is composing', { isComposing: true }],
    ['as Safari ends the composition', { keyCode: 229 }],
  ])('leaves Enter to an input method %s', async (_when, keyInit) => {
    const field = await openSearch()
    await userEvent.keyboard('monty')

    fireEvent.keyDown(field, { key: 'Enter', ...keyInit })
    expect(screen.getByTestId('address').textContent).toBe('/')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('keeps the highlight on its row when species arrive above it', async () => {
    let answer: (species: Species[]) => void = () => {}
    serve({ species: () => new Promise((resolve) => (answer = resolve)) })
    await openSearch()

    await userEvent.keyboard('mont{ArrowDown}{ArrowDown}')
    expect(highlightedName()).toContain('Search all species for “mont”')

    await waitFor(() =>
      expect(mockedRequest).toHaveBeenCalledWith(expect.stringContaining('q=mont'), expect.anything()),
    )
    answer([speciesRecord({ id: 5, common_name: 'Montbretia' })])
    await screen.findByRole('option', { name: /Montbretia/ })
    expect(highlightedName()).toContain('Search all species for “mont”')

    await userEvent.keyboard('y')
    expect(highlightedName()).toBeNull()
  })

  it.each([
    ['living', /Living Room/, '/?space_id=3'],
    ['boston', /Boston Fern/, '/encyclopedia/species/5'],
    ['a&b', /Search all species/, '/encyclopedia?q=a%26b'],
    ['jour', /Journal/, '/journal'],
  ])('typing "%s" and choosing %s goes to %s', async (query, name, address) => {
    serve({ species: async () => [speciesRecord({ id: 5, common_name: 'Boston Fern' })] })
    await openSearch()

    await userEvent.keyboard(query)
    await userEvent.click(await screen.findByRole('option', { name }))
    expect(screen.getByTestId('address')).toHaveTextContent(address)
  })

  it('puts an action above the wider species search', async () => {
    serve({ species: async () => [] })
    await openSearch()

    await userEvent.keyboard('add a space')
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(2))
    await userEvent.keyboard('{ArrowDown}')
    expect(highlightedName()).toContain('Add a space')
    await userEvent.keyboard('{ArrowDown}')
    expect(highlightedName()).toContain('Search all species for “add a space”')
  })

  it('gives a plant and a species of the same name their own rows and pages', async () => {
    serve({ species: async () => [speciesRecord({ id: 5, common_name: 'Monty' })] })
    await openSearch()
    await userEvent.keyboard('monty')

    const speciesGroup = await screen.findByRole('group', { name: 'Species' })
    await userEvent.click(await within(speciesGroup).findByRole('option', { name: /^Monty/ }))
    expect(screen.getByTestId('address')).toHaveTextContent('/encyclopedia/species/5')
  })

  it.each(['Add a plant', 'Add a space'])('%s closes the search and opens its dialog', async (action) => {
    await openSearch()
    await userEvent.click(screen.getByRole('option', { name: new RegExp(action) }))

    expect(screen.getByText(`${action} is open`)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('closes on Escape, returns focus to the button and opens empty the next time', async () => {
    await openSearch()
    await userEvent.keyboard('monty{Escape}')
    expect(screen.getByRole('button', { name: 'Open search' })).toHaveFocus()

    // Reopened while the last one is still closing.
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('combobox')).toHaveValue('')
    expect(screen.getByRole('combobox')).toHaveFocus()
  })

  it("returns focus to a page's own field", async () => {
    renderPage()
    const pageField = screen.getByRole('textbox', { name: 'Page field' })
    await userEvent.type(pageField, '/')
    expect(await screen.findByRole('combobox')).toHaveFocus()

    await userEvent.keyboard('{Escape}')
    expect(pageField).toHaveFocus()
  })

  it('tries a failed list again without closing, and does not count it as a result', async () => {
    serve({ plantsFail: true })
    await openSearch()
    expect(screen.getByRole('status')).toHaveTextContent('7 results')

    serve()
    await userEvent.click(screen.getByRole('option', { name: /Couldn't load plants/ }))
    expect(await screen.findByRole('option', { name: /Monty/ })).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('says when nothing matches', async () => {
    const field = await openSearch()
    await userEvent.keyboard('q')

    expect(await screen.findByText('Nothing matches “q”.')).toBeInTheDocument()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(field).toHaveAttribute('aria-expanded', 'false')
  })
})
