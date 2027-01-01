import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Dialog from '../../../src/components/ui/Dialog'

describe('Dialog', () => {
  describe('visibility', () => {
    it('renders nothing when open is false', () => {
      render(
        <Dialog open={false} onClose={() => {}} title="Test">
          <p>Body</p>
        </Dialog>,
      )
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(screen.queryByText('Body')).not.toBeInTheDocument()
    })

    it('portals dialog content to document.body when open is true', () => {
      render(
        <Dialog open={true} onClose={() => {}} title="Test">
          <p>Body</p>
        </Dialog>,
      )
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(screen.getByText('Body')).toBeInTheDocument()
    })
  })

  describe('accessibility', () => {
    it('sets role="dialog" + aria-modal="true" on the card', () => {
      render(
        <Dialog open={true} onClose={() => {}} title="Confirm">
          <p>Body</p>
        </Dialog>,
      )
      const dialog = screen.getByRole('dialog')
      expect(dialog).toHaveAttribute('aria-modal', 'true')
    })

    it('is modal no longer once it is on its way out, when focus has gone back to the page', () => {
      const dialogWith = (open: boolean) => (
        <Dialog open={open} onClose={() => {}} title="Confirm">
          <p>Body</p>
        </Dialog>
      )
      const { rerender } = render(dialogWith(true))
      const dialog = screen.getByRole('dialog')
      rerender(dialogWith(false))

      expect(dialog).toBeInTheDocument()
      expect(dialog).toHaveAttribute('aria-modal', 'false')
    })

    it('links aria-labelledby to the hidden title heading', () => {
      render(
        <Dialog open={true} onClose={() => {}} title="Confirm water">
          <p>Body</p>
        </Dialog>,
      )
      const dialog = screen.getByRole('dialog')
      const labelledBy = dialog.getAttribute('aria-labelledby')
      if (!labelledBy) throw new Error('expected aria-labelledby to be set')
      const heading = document.getElementById(labelledBy)
      expect(heading).toHaveTextContent('Confirm water')
    })

    it('omits aria-labelledby when no title is provided', () => {
      render(
        <Dialog open={true} onClose={() => {}}>
          <p>Body</p>
        </Dialog>,
      )
      expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-labelledby')
    })

    it('takes its accessible description from ariaDescribedBy', () => {
      render(
        <Dialog open={true} onClose={() => {}} title="Delete" ariaDescribedBy="consequence">
          <p id="consequence">This can't be undone.</p>
        </Dialog>,
      )
      expect(screen.getByRole('dialog')).toHaveAccessibleDescription("This can't be undone.")
    })
  })

  describe('focus', () => {
    it.each([
      ['a button', <button key="opener" type="button" aria-label="Opener" />],
      ['a text field', <input key="opener" aria-label="Opener" />],
      ['a text area', <textarea key="opener" aria-label="Opener" />],
    ])('returns to %s when it closes', (_name, opener) => {
      const withDialog = (open: boolean) => (
        <>
          {opener}
          <Dialog open={open} onClose={() => {}} title="Test">
            <p>Body</p>
          </Dialog>
        </>
      )
      const { rerender } = render(withDialog(false))
      screen.getByLabelText('Opener').focus()

      rerender(withDialog(true))
      expect(screen.getByRole('dialog')).toHaveFocus()
      rerender(withDialog(false))
      expect(screen.getByLabelText('Opener')).toHaveFocus()
    })

    it('returns to its opener when a field inside takes focus as it opens', () => {
      const withDialog = (open: boolean) => (
        <>
          <button type="button">Add a plant</button>
          <Dialog open={open} onClose={() => {}} title="Test">
            <input autoFocus aria-label="Species" />
          </Dialog>
        </>
      )
      const { rerender } = render(withDialog(false))
      screen.getByText('Add a plant').focus()

      rerender(withDialog(true))
      rerender(withDialog(false))
      expect(screen.getByText('Add a plant')).toHaveFocus()
    })

    it('goes to the page when what opened it has gone', () => {
      const withDialog = (open: boolean, hasOpener: boolean) => (
        <main tabIndex={-1}>
          {hasOpener && <button type="button">Add your first space</button>}
          <Dialog open={open} onClose={() => {}} title="Test">
            <p>Body</p>
          </Dialog>
        </main>
      )
      const { rerender } = render(withDialog(false, true))
      screen.getByText('Add your first space').focus()

      rerender(withDialog(true, true))
      rerender(withDialog(true, false))
      rerender(withDialog(false, false))
      expect(screen.getByRole('main')).toHaveFocus()
    })
  })

  describe('close triggers', () => {
    it('calls onClose when the overlay is clicked', () => {
      const onClose = vi.fn()
      render(
        <Dialog open={true} onClose={onClose} title="Test">
          <p>Body</p>
        </Dialog>,
      )
      fireEvent.click(screen.getByRole('button', { name: /Close dialog/i }))
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('calls onClose when the close button is clicked', () => {
      const onClose = vi.fn()
      render(
        <Dialog open={true} onClose={onClose} title="Test">
          <p>Body</p>
        </Dialog>,
      )
      fireEvent.click(screen.getByRole('button', { name: 'Close Test' }))
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('calls onClose when the Escape key is pressed', () => {
      const onClose = vi.fn()
      render(
        <Dialog open={true} onClose={onClose} title="Test">
          <p>Body</p>
        </Dialog>,
      )
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('does NOT call onClose for other keys', () => {
      const onClose = vi.fn()
      render(
        <Dialog open={true} onClose={onClose} title="Test">
          <p>Body</p>
        </Dialog>,
      )
      fireEvent.keyDown(document, { key: 'Enter' })
      fireEvent.keyDown(document, { key: 'a' })
      expect(onClose).not.toHaveBeenCalled()
    })
  })

  describe('focus return from a menu', () => {
    function openOver(menu: string, focusOn: string) {
      document.body.insertAdjacentHTML('beforeend', `<div data-testid="page">${menu}</div>`)
      screen.getByText(focusOn).focus()
      const { rerender } = render(
        <Dialog open title="Test">
          <p>Body</p>
        </Dialog>,
      )
      rerender(
        <Dialog open={false} title="Test">
          <p>Body</p>
        </Dialog>,
      )
    }
    afterEach(() => screen.getByTestId('page').remove())

    it('goes to the button that opened the menu', () => {
      openOver('<button aria-controls="m1">Open</button><div role="menu" id="m1"><button>Edit</button></div>', 'Edit')
      expect(screen.getByText('Open')).toHaveFocus()
    })

    it('goes back to the item in a menu with no button, like the action wheel', () => {
      openOver('<div role="menu"><button>Water</button></div>', 'Water')
      expect(screen.getByText('Water')).toHaveFocus()
    })
  })
})
