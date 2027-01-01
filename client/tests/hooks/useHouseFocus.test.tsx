import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useHouseFocus } from '../../src/hooks/useHouseFocus'
import { HOUSE_VIEW, type HouseView } from '../../src/utils/house/view'

const FERN: HouseView = { kind: 'plant', plantId: 2 }
const KITCHEN: HouseView = { kind: 'room', roomId: 4 }

const openerRef = { current: null as HTMLElement | null }
const plantButtons = { current: new Map<number, HTMLElement>() }
const roomButtons = { current: new Map<number, HTMLElement>() }
const detailsColumns = { current: new Set<HTMLElement>() }
const focusHeading = vi.fn()

function addButton(): HTMLButtonElement {
  return document.body.appendChild(document.createElement('button'))
}

// Opens a view, and hands back a way to return to the house from it.
function openFrom(view: HouseView) {
  const { rerender } = renderHook(
    (shown: { view: HouseView; isHouseSettled: boolean }) =>
      useHouseFocus({ ...shown, openerRef, plantButtons, roomButtons, detailsColumns, focusHeading }),
    { initialProps: { view, isHouseSettled: false } },
  )
  return (isHouseSettled = true) => rerender({ view: HOUSE_VIEW, isHouseSettled })
}

beforeEach(() => {
  document.body.innerHTML = ''
  openerRef.current = null
  plantButtons.current.clear()
  roomButtons.current.clear()
  detailsColumns.current.clear()
  focusHeading.mockClear()
})

describe('useHouseFocus', () => {
  it('returns focus to what opened the view, and forgets it', () => {
    const opener = addButton()
    roomButtons.current.set(4, addButton())
    openerRef.current = opener
    openFrom(KITCHEN)()

    expect(opener).toHaveFocus()
    expect(openerRef.current).toBeNull()
  })

  it.each([
    ['plant', FERN, () => plantButtons.current.set(2, addButton()).get(2)],
    ['room', KITCHEN, () => roomButtons.current.set(4, addButton()).get(4)],
  ] as const)("returns it to the %s's button when nothing opened it, or that has gone", (_kind, view, drawButton) => {
    const button = drawButton()
    const gone = addButton()
    gone.remove()
    openerRef.current = gone
    openFrom(view)()

    expect(button).toHaveFocus()
    expect(focusHeading).not.toHaveBeenCalled()
  })

  it('asks for the heading when there is no button either', () => {
    openFrom(KITCHEN)()
    expect(focusHeading).toHaveBeenCalledOnce()
  })

  it('asks for the heading when the button is there but cannot take focus yet', () => {
    const name = addButton()
    name.disabled = true
    roomButtons.current.set(4, name)
    openFrom(KITCHEN)()

    expect(focusHeading).toHaveBeenCalledOnce()
  })

  it('waits until the house is whole', () => {
    const name = addButton()
    roomButtons.current.set(4, name)
    const goHome = openFrom(KITCHEN)

    goHome(false)
    expect(name).not.toHaveFocus()
    goHome(true)
    expect(name).toHaveFocus()
  })

  it('counts focus left in a column still fading out as free, though another column has arrived', () => {
    const name = addButton()
    roomButtons.current.set(4, name)
    const leaving = document.body.appendChild(document.createElement('div'))
    const back = leaving.appendChild(document.createElement('button'))
    detailsColumns.current.add(leaving).add(document.body.appendChild(document.createElement('div')))
    back.focus()
    openFrom(KITCHEN)()

    expect(name).toHaveFocus()
  })

  it('leaves focus alone when the person has moved it somewhere else', () => {
    roomButtons.current.set(4, addButton())
    const elsewhere = document.body.appendChild(document.createElement('input'))
    elsewhere.focus()
    openFrom(KITCHEN)()

    expect(elsewhere).toHaveFocus()
    expect(focusHeading).not.toHaveBeenCalled()
  })

  it('takes none from under an open dialog', () => {
    roomButtons.current.set(4, addButton())
    document.body.insertAdjacentHTML('beforeend', '<div role="dialog" aria-modal="true"></div>')
    openFrom(KITCHEN)()

    expect(document.body).toHaveFocus()
    expect(focusHeading).not.toHaveBeenCalled()
  })
})
