import { faPenToSquare, faTrash } from '@fortawesome/free-solid-svg-icons'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import Menu from '../../../src/components/ui/Menu'

function renderBasic({ onEdit = vi.fn(), onDelete = vi.fn() } = {}) {
  render(
    <Menu label="Living Room actions">
      <Menu.Trigger />
      <Menu.Items>
        <Menu.Item icon={faPenToSquare} onClick={onEdit}>
          Edit space
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item icon={faTrash} variant="danger" onClick={onDelete}>
          Delete space
        </Menu.Item>
      </Menu.Items>
    </Menu>,
  )
  return { onEdit, onDelete }
}

describe('Menu', () => {
  describe('trigger + open state', () => {
    it('renders a trigger button labelled by `label`', () => {
      renderBasic()
      expect(screen.getByRole('button', { name: 'Living Room actions' })).toBeInTheDocument()
    })

    it('uses the vertical ellipsis by default, the app-wide action-menu icon', () => {
      renderBasic()
      const trigger = screen.getByRole('button', { name: 'Living Room actions' })
      expect(trigger.querySelector('svg')).toHaveAttribute('data-icon', 'ellipsis-vertical')
    })

    it('hands its button to onElement while it is on the page, and still returns focus to it', async () => {
      const onElement = vi.fn()
      const { unmount } = render(
        <Menu label="Living Room actions">
          <Menu.Trigger onElement={onElement} />
          <Menu.Items>
            <Menu.Item onClick={vi.fn()}>Edit space</Menu.Item>
          </Menu.Items>
        </Menu>,
      )
      const trigger = screen.getByRole('button', { name: 'Living Room actions' })
      expect(onElement).toHaveBeenLastCalledWith(trigger)

      await userEvent.click(trigger)
      await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Edit space' })).toHaveFocus())
      await userEvent.keyboard('{Escape}')
      expect(trigger).toHaveFocus()

      unmount()
      expect(onElement).toHaveBeenLastCalledWith(null)
    })

    it('panel is hidden until trigger is clicked', () => {
      renderBasic()
      expect(screen.queryByRole('menu')).toBeNull()
    })

    it('reveals the panel on click and items become reachable', () => {
      renderBasic()
      fireEvent.click(screen.getByRole('button', { name: 'Living Room actions' }))
      expect(screen.getByRole('menu')).toBeInTheDocument()
      expect(screen.getByRole('menuitem', { name: /Edit space/ })).toBeInTheDocument()
      expect(screen.getByRole('menuitem', { name: /Delete space/ })).toBeInTheDocument()
    })

    it('trigger advertises aria-haspopup + aria-expanded', () => {
      renderBasic()
      const trigger = screen.getByRole('button', { name: 'Living Room actions' })
      expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
      expect(trigger).toHaveAttribute('aria-expanded', 'false')
      fireEvent.click(trigger)
      expect(trigger).toHaveAttribute('aria-expanded', 'true')
    })
  })

  describe('item activation', () => {
    it('clicking a menuitem fires its onClick and closes the panel', async () => {
      const { onEdit } = renderBasic()
      fireEvent.click(screen.getByRole('button', { name: 'Living Room actions' }))
      fireEvent.click(screen.getByRole('menuitem', { name: /Edit space/ }))
      expect(onEdit).toHaveBeenCalledOnce()
      // AnimatePresence keeps the panel mounted during the exit animation;
      // wait for it to fully unmount.
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    })

    it('has focus back on the trigger before the choice runs, so a dialog it opens can return there', () => {
      const focusedAtChoice: (Element | null)[] = []
      renderBasic({ onEdit: vi.fn(() => focusedAtChoice.push(document.activeElement)) })
      const trigger = screen.getByRole('button', { name: 'Living Room actions' })
      fireEvent.click(trigger)
      fireEvent.click(screen.getByRole('menuitem', { name: /Edit space/ }))

      expect(focusedAtChoice).toEqual([trigger])
    })

    it('danger variant applies the coral hover class', () => {
      renderBasic()
      fireEvent.click(screen.getByRole('button', { name: 'Living Room actions' }))
      const deleteItem = screen.getByRole('menuitem', { name: /Delete space/ })
      expect(deleteItem.className).toMatch(/text-coral-deep/)
    })
  })

  describe('escape + outside click', () => {
    it('Esc closes the panel', async () => {
      renderBasic()
      fireEvent.click(screen.getByRole('button', { name: 'Living Room actions' }))
      fireEvent.keyDown(document, { key: 'Escape' })
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    })

    it('mousedown outside the panel closes it', async () => {
      renderBasic()
      fireEvent.click(screen.getByRole('button', { name: 'Living Room actions' }))
      fireEvent.mouseDown(document.body)
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    })

    it('closes and gives up the arrow keys when focus goes elsewhere', async () => {
      renderBasic()
      document.body.insertAdjacentHTML('beforeend', '<input aria-label="Search" />')
      const field = screen.getByRole('textbox', { name: 'Search' })
      fireEvent.click(screen.getByRole('button', { name: 'Living Room actions' }))
      await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Edit space' })).toHaveFocus())

      act(() => field.focus())
      fireEvent.keyDown(field, { key: 'ArrowDown' })
      expect(field).toHaveFocus()
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
      field.remove()
    })
  })

  describe('link items', () => {
    function LocationProbe() {
      return <output data-testid="location">{useLocation().pathname}</output>
    }

    async function openPages() {
      render(
        <MemoryRouter>
          <Menu label="Menu">
            <Menu.Trigger />
            <Menu.Items>
              <Menu.Item to="/" current>
                Home
              </Menu.Item>
              <Menu.Item to="/me">Me</Menu.Item>
              <Menu.Item onClick={() => {}}>Log out</Menu.Item>
            </Menu.Items>
          </Menu>
          <LocationProbe />
        </MemoryRouter>,
      )
      await userEvent.click(screen.getByRole('button', { name: 'Menu' }))
      await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Home' })).toHaveFocus())
    }

    it('are menuitems with an address, beside items that stay buttons', async () => {
      await openPages()

      expect(screen.getByRole('menuitem', { name: 'Me' })).toHaveAttribute('href', '/me')
      expect(screen.getByRole('menuitem', { name: 'Log out' }).tagName).toBe('BUTTON')
    })

    it('mark only the current page', async () => {
      await openPages()

      expect(screen.getByRole('menuitem', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
      expect(screen.getByRole('menuitem', { name: 'Me' })).not.toHaveAttribute('aria-current')
    })

    it.each(['{Enter}', ' '])('are reached by arrow key, followed with %j, and close the menu', async (key) => {
      await openPages()
      await userEvent.keyboard(`{ArrowDown}${key}`)

      expect(screen.getByTestId('location')).toHaveTextContent('/me')
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
      expect(screen.getByRole('button', { name: 'Menu' })).toHaveFocus()
    })

    it('share one arrow-key order with the buttons', async () => {
      await openPages()
      await userEvent.keyboard('{ArrowDown}{ArrowDown}')

      expect(screen.getByRole('menuitem', { name: 'Log out' })).toHaveFocus()
    })
  })

  describe('portal rendering', () => {
    it('panel renders into document.body so it escapes overflow-hidden ancestors', () => {
      renderBasic()
      fireEvent.click(screen.getByRole('button', { name: 'Living Room actions' }))
      const panel = screen.getByRole('menu')
      expect(panel.parentElement).toBe(document.body)
    })
  })

  describe('hidden until subcomponents inside provider', () => {
    it('throws if Menu subcomponents are used outside <Menu>', () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      expect(() => render(<Menu.Trigger />)).toThrow(/Menu subcomponents must be inside <Menu>/)
      errorSpy.mockRestore()
    })
  })

  describe('onOpenChange', () => {
    it('says when the menu opens and closes, and nothing before it is ever opened', async () => {
      const onOpenChange = vi.fn()
      render(
        <Menu label="Kitchen actions" onOpenChange={onOpenChange}>
          <Menu.Trigger />
          <Menu.Items>
            <Menu.Item onClick={vi.fn()}>Edit space</Menu.Item>
          </Menu.Items>
        </Menu>,
      )
      expect(onOpenChange).not.toHaveBeenCalled()

      fireEvent.click(screen.getByRole('button', { name: 'Kitchen actions' }))
      expect(onOpenChange).toHaveBeenLastCalledWith(true)

      fireEvent.click(screen.getByRole('menuitem', { name: 'Edit space' }))
      await waitFor(() => expect(onOpenChange).toHaveBeenLastCalledWith(false))
    })
  })
})
