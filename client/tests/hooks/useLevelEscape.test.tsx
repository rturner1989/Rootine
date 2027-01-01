import { fireEvent, render, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLevelEscape } from '../../src/hooks/useLevelEscape'

const onLeave = vi.fn()

function Level({ isOpen = true, overlay }: { isOpen?: boolean; overlay?: 'menu' | 'dialog' }) {
  const regionRef = useRef<HTMLDivElement>(null)
  const [isOverlaid, setIsOverlaid] = useState(overlay !== undefined)
  useLevelEscape(regionRef, isOpen, onLeave)
  return (
    <>
      <button type="button">Top bar</button>
      <main tabIndex={-1}>
        <div ref={regionRef}>
          <button type="button">Tile</button>
          <button type="button" onKeyDown={(event) => event.preventDefault()}>
            Takes the key
          </button>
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

beforeEach(() => onLeave.mockClear())

describe('useLevelEscape', () => {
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

  it('listens only while a level is open', () => {
    render(<Level isOpen={false} />)
    fireEvent.keyDown(document.body, { key: 'Escape' })

    expect(onLeave).not.toHaveBeenCalled()
  })
})
