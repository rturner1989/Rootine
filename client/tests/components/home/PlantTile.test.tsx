import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PlantTile from '../../../src/components/home/PlantTile'
import { PlantActionsProvider } from '../../../src/context/PlantActionsContext'
import { ToastProvider } from '../../../src/context/ToastContext'
import { plantRecord } from '../../helpers/records'

vi.mock('../../../src/api/client', () => ({ request: vi.fn(() => new Promise(() => {})) }))

const MONTY = plantRecord({ id: 5, nickname: 'Monty', care_due: ['water'] })

function renderTile(light: { isLit?: boolean; onLight?: (plantId: number, isLit: boolean) => void } = {}) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <MemoryRouter>
          <PlantActionsProvider>
            <ul>
              <PlantTile plant={MONTY} to="/spaces/4/plants/5" roomHeadingRef={createRef()} {...light} />
            </ul>
            <button type="button">Elsewhere</button>
          </PlantActionsProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
  return screen.getByRole('listitem')
}

// jsdom has no :focus-visible or :hover of its own, so a test says what the
// browser would.
function answerFor(pseudoClass: ':focus-visible' | ':hover', isMatch: boolean) {
  const matches = Element.prototype.matches
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
    return selector === pseudoClass ? isMatch : matches.call(this, selector)
  })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PlantTile, lighting with its plant in the drawing', () => {
  it('says when the pointer arrives and leaves', () => {
    const onLight = vi.fn()
    const tile = renderTile({ onLight })

    fireEvent.pointerEnter(tile)
    expect(onLight).toHaveBeenLastCalledWith(5, true)
    fireEvent.pointerLeave(tile)
    expect(onLight).toHaveBeenLastCalledWith(5, false)
  })

  it('stays lit while the keyboard moves within it, and lets go as focus leaves', async () => {
    answerFor(':focus-visible', true)
    const onLight = vi.fn()
    renderTile({ onLight })

    await userEvent.tab()
    expect(screen.getByRole('link', { name: /^Monty,/ })).toHaveFocus()
    expect(screen.getByRole('link', { name: /^Monty,/ })).toHaveAttribute('href', '/spaces/4/plants/5')
    expect(onLight).toHaveBeenLastCalledWith(5, true)

    await userEvent.tab()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Water Monty' })).toHaveFocus()
    expect(onLight).not.toHaveBeenCalledWith(5, false)

    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus()
    expect(onLight).toHaveBeenLastCalledWith(5, false)
  })

  it('is not lit by focus the keyboard would not show, which a press leaves on its button', () => {
    answerFor(':focus-visible', false)
    const onLight = vi.fn()
    renderTile({ onLight })

    fireEvent.focus(screen.getByRole('button', { name: 'Water Monty' }))
    expect(onLight).not.toHaveBeenCalled()
  })

  it('stays lit under the pointer when its menu opens and takes focus out of it', async () => {
    answerFor(':hover', true)
    const onLight = vi.fn()
    const tile = renderTile({ onLight })

    await userEvent.click(screen.getByRole('button', { name: 'Monty actions' }))
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Edit plant' })).toHaveFocus())
    expect(tile).not.toContainElement(screen.getByRole('menu'))
    expect(onLight).not.toHaveBeenCalledWith(5, false)
  })

  it.each([
    ['lit in an opened room', true, 'true'],
    ['unlit in an opened room', false, 'false'],
    ['in the Simple view, where hover alone decides', undefined, null],
  ])('marks a tile %s', (_where, isLit, mark) => {
    expect(renderTile({ isLit }).getAttribute('data-lit')).toBe(mark)
  })
})
