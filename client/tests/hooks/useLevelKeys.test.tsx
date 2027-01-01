import { fireEvent, render, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLevelKeys } from '../../src/hooks/useLevelKeys'

const onLeave = vi.fn()
const onTurn = vi.fn()

type LevelProps = { isOpen?: boolean; overlay?: 'menu' | 'dialog'; overflowY?: 'auto' | 'visible' }

function Level({ isOpen = true, overlay, overflowY = 'visible' }: LevelProps) {
  const regionRef = useRef<HTMLDivElement>(null)
  const [isOverlaid, setIsOverlaid] = useState(overlay !== undefined)
  useLevelKeys(regionRef, { isOpen, onLeave, onTurn })
  return (
    <>
      <button type="button">Top bar</button>
      <main tabIndex={-1}>
        <div ref={regionRef}>
          <button type="button">Tile</button>
          <button type="button" onKeyDown={(event) => event.preventDefault()}>
            Takes the key
          </button>
          <input aria-label="Name" />
          <div data-testid="list" style={{ overflowY }}>
            <button type="button">Row</button>
          </div>
          {isOverlaid && (
            // biome-ignore lint/a11y/noStaticElementInteractions: a stand-in for a menu or dialog, closing on a key as they do
            <div role={overlay} tabIndex={-1} onKeyDown={() => setIsOverlaid(false)}>
              Overlay
            </div>
          )}
        </div>
      </main>
    </>
  )
}

beforeEach(() => {
  onLeave.mockClear()
  onTurn.mockClear()
})

// jsdom lays nothing out, so a list is given its sizes.
function standList(scrollTop: number) {
  const list = screen.getByTestId('list')
  Object.defineProperties(list, { clientHeight: { value: 100 }, scrollHeight: { value: 300 } })
  list.scrollTop = scrollTop
}

const button = (name: string) => screen.getByRole('button', { name })

describe('useLevelKeys', () => {
  it.each([
    ['a control in the region', () => screen.getByRole('button', { name: 'Tile' })],
    ['<main>', () => screen.getByRole('main')],
    ['the page, after a load or a click on the drawing', () => document.body],
  ])('goes up a level from %s', (_place, from) => {
    render(<Level />)
    fireEvent.keyDown(from(), { key: 'Escape' })

    expect(onLeave).toHaveBeenCalledOnce()
  })

  it('leaves the key alone from the top bar', () => {
    render(<Level />)
    fireEvent.keyDown(screen.getByRole('button', { name: 'Top bar' }), { key: 'Escape' })

    expect(onLeave).not.toHaveBeenCalled()
  })

  it.each([
    'menu',
    'dialog',
  ] as const)('gives an open %s the key first, though it has closed by the time', (overlay) => {
    render(<Level overlay={overlay} />)
    fireEvent.keyDown(screen.getByRole(overlay), { key: 'Escape' })
    expect(onLeave).not.toHaveBeenCalled()
    expect(screen.queryByRole(overlay)).toBeNull()

    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(onLeave).toHaveBeenCalledOnce()
  })

  it('ignores a key something else took, one held down, and every other key', () => {
    render(<Level />)
    fireEvent.keyDown(screen.getByRole('button', { name: 'Takes the key' }), { key: 'Escape' })
    fireEvent.keyDown(document.body, { key: 'Escape', repeat: true })
    fireEvent.keyDown(document.body, { key: 'Enter' })

    expect(onLeave).not.toHaveBeenCalled()
  })

  it('leaves Escape alone on the house, where there is no level to leave', () => {
    render(<Level isOpen={false} />)
    fireEvent.keyDown(document.body, { key: 'Escape' })

    expect(onLeave).not.toHaveBeenCalled()
  })

  it.each([
    ['a control in the region', () => button('Tile')],
    ['the page', () => document.body],
  ])('steps with the arrow keys from %s, on the house and in a room, and keeps the page still', (_place, from) => {
    render(<Level isOpen={false} />)
    const wasLeftAlone = fireEvent.keyDown(from(), { key: 'ArrowDown' })
    fireEvent.keyDown(from(), { key: 'ArrowUp' })

    expect(onTurn.mock.calls).toEqual([[1], [-1]])
    expect(wasLeftAlone).toBe(false)
  })

  it('steps once for an arrow key held down, and still keeps the page from scrolling', () => {
    render(<Level />)
    fireEvent.keyDown(document.body, { key: 'ArrowDown' })
    const wasLeftAlone = fireEvent.keyDown(document.body, { key: 'ArrowDown', repeat: true })

    expect(onTurn).toHaveBeenCalledOnce()
    expect(wasLeftAlone).toBe(false)
  })

  it('leaves the arrows to the top bar, a field, what took them, and a shortcut', () => {
    render(<Level />)
    fireEvent.keyDown(button('Top bar'), { key: 'ArrowDown' })
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'ArrowDown' })
    fireEvent.keyDown(button('Takes the key'), { key: 'ArrowDown' })
    for (const held of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey'])
      fireEvent.keyDown(document.body, { key: 'ArrowDown', [held]: true })

    expect(onTurn).not.toHaveBeenCalled()
  })

  it('leaves the arrows to an open menu', () => {
    render(<Level overlay="menu" />)
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' })

    expect(onTurn).not.toHaveBeenCalled()
  })

  it('lets a list with more to show scroll first, and steps from its end', () => {
    render(<Level overflowY="auto" />)
    standList(0)
    fireEvent.keyDown(button('Row'), { key: 'ArrowDown' })
    expect(onTurn).not.toHaveBeenCalled()

    standList(200)
    fireEvent.keyDown(button('Row'), { key: 'ArrowDown' })
    expect(onTurn.mock.calls).toEqual([[1]])
  })
})
