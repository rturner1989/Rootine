import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PopoverPlacement } from '../../../src/components/ui/Popover'
import Popover from '../../../src/components/ui/Popover'

function Harness({ modal = true, startOpen = true }) {
  const [open, setOpen] = useState(startOpen)
  const anchorRef = useRef(null)
  return (
    <div>
      <button type="button" ref={anchorRef} onClick={() => setOpen(true)}>
        Trigger
      </button>
      <button type="button" onClick={() => setOpen(false)}>
        External close
      </button>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchorRef}
        role="dialog"
        label="Test dialog"
        modal={modal}
      >
        <button type="button">First</button>
        <button type="button">Second</button>
        <button type="button">Last</button>
      </Popover>
    </div>
  )
}

describe('Popover', () => {
  it('renders the panel when open and hides it when closed', async () => {
    render(<Harness />)
    expect(screen.getByRole('dialog', { name: 'Test dialog' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'External close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  describe('modal', () => {
    it('marks the panel aria-modal when modal', () => {
      render(<Harness modal />)
      expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true')
    })

    it('omits aria-modal when not modal', () => {
      render(<Harness modal={false} />)
      expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-modal')
    })

    it('traps Tab — wraps from last focusable back to first', () => {
      render(<Harness modal />)
      const last = screen.getByRole('button', { name: 'Last' })
      last.focus()
      fireEvent.keyDown(document, { key: 'Tab' })
      expect(screen.getByRole('button', { name: 'First' })).toHaveFocus()
    })

    it('traps Shift+Tab — wraps from first focusable to last', () => {
      render(<Harness modal />)
      const first = screen.getByRole('button', { name: 'First' })
      first.focus()
      fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
      expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus()
    })

    it('does not trap Tab when not modal', () => {
      render(<Harness modal={false} />)
      const last = screen.getByRole('button', { name: 'Last' })
      last.focus()
      fireEvent.keyDown(document, { key: 'Tab' })
      expect(last).toHaveFocus()
    })

    it('restores focus to the trigger on close', async () => {
      render(<Harness modal />)
      fireEvent.click(screen.getByRole('button', { name: 'External close' }))
      await waitFor(() => expect(screen.getByRole('button', { name: 'Trigger' })).toHaveFocus())
    })
  })

  describe('portal placement stays in the viewport', () => {
    const PANEL = { width: 320, height: 480 }

    beforeEach(() => {
      vi.stubGlobal('innerWidth', 1280)
      vi.stubGlobal('innerHeight', 778)
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(PANEL.width)
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(PANEL.height)
    })

    afterEach(() => {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    })

    function anchorAt(top: number, left: number) {
      return { top, bottom: top + 60, left, right: left + 100, width: 100, height: 60, x: left, y: top } as DOMRect
    }

    function PortalHarness({ placement, rect }: { placement: PopoverPlacement; rect: DOMRect }) {
      const anchorRef = useRef<HTMLButtonElement>(null)
      return (
        <div>
          <button
            type="button"
            ref={(node) => {
              anchorRef.current = node
              if (node) node.getBoundingClientRect = () => rect
            }}
          >
            Day
          </button>
          <Popover open onClose={() => {}} anchorRef={anchorRef} portal placement={placement} label="Day detail">
            <p>Entries</p>
          </Popover>
        </div>
      )
    }

    function panelStyle() {
      return screen.getByRole('dialog', { name: 'Day detail' }).style
    }

    it('keeps the preferred side when the panel fits there', () => {
      render(<PortalHarness placement="bottom-left" rect={anchorAt(100, 200)} />)
      expect(panelStyle().top).toBe('166px')
      expect(panelStyle().left).toBe('200px')
    })

    it('flips below the anchor when there is no room above', () => {
      render(<PortalHarness placement="top-left" rect={anchorAt(200, 200)} />)
      expect(panelStyle().top).toBe('266px')
    })

    it('shifts down to the viewport margin when neither side fits', () => {
      render(<PortalHarness placement="top-left" rect={anchorAt(440, 200)} />)
      expect(panelStyle().top).toBe('8px')
    })

    it('shifts left when a left-aligned panel would run off the right edge', () => {
      render(<PortalHarness placement="bottom-left" rect={anchorAt(100, 1100)} />)
      expect(panelStyle().left).toBe(`${1280 - 8 - PANEL.width}px`)
    })
  })
})
