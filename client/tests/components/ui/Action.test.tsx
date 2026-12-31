import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { FormEvent, ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import Action from '../../../src/components/ui/Action'

// Small helper so Action's <Link> branch has a router above it.
function renderWithRouter(ui: ReactElement) {
  return render(ui, { wrapper: MemoryRouter })
}

const css = readFileSync(resolve(__dirname, '../../../src/globals.css'), 'utf8')

describe('Action', () => {
  describe('element selection', () => {
    it('renders a <button> when neither to nor href is given', () => {
      render(<Action onClick={() => {}}>Save</Action>)
      expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    })

    it('renders a <Link> when `to` is given', () => {
      renderWithRouter(<Action to="/foo">Go</Action>)
      const link = screen.getByRole('link', { name: 'Go' })
      expect(link).toHaveAttribute('href', '/foo')
    })

    it('renders an <a> when `href` is given', () => {
      render(<Action href="https://example.com">Docs</Action>)
      expect(screen.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', 'https://example.com')
    })
  })

  describe('button defaults', () => {
    it('defaults <button> to type="button" to prevent accidental form submission', () => {
      render(<Action>Click</Action>)
      expect(screen.getByRole('button')).toHaveAttribute('type', 'button')
    })

    it('allows overriding type="submit" explicitly', () => {
      render(<Action type="submit">Submit</Action>)
      expect(screen.getByRole('button')).toHaveAttribute('type', 'submit')
    })

    it('fires onClick when clicked', async () => {
      const handleClick = vi.fn()
      render(<Action onClick={handleClick}>Click</Action>)
      await userEvent.click(screen.getByRole('button'))
      expect(handleClick).toHaveBeenCalledOnce()
    })
  })

  describe('busy', () => {
    it('keeps its name and focus, says it is busy, and does nothing on a press', async () => {
      const handleClick = vi.fn()
      const { rerender } = render(<Action onClick={handleClick}>Try again</Action>)
      const button = screen.getByRole('button', { name: 'Try again' })
      button.focus()

      rerender(
        <Action onClick={handleClick} busy>
          Try again
        </Action>,
      )
      expect(button).toHaveFocus()
      expect(button).toHaveAccessibleName('Try again')
      expect(button).toHaveAttribute('aria-busy', 'true')
      expect(button).toHaveAttribute('aria-disabled', 'true')
      await userEvent.click(button)
      expect(handleClick).not.toHaveBeenCalled()
    })
  })

  it('submits nothing while a submit button is busy', async () => {
    const handleSubmit = vi.fn((event: FormEvent) => event.preventDefault())
    render(
      <form onSubmit={handleSubmit}>
        <Action type="submit" busy>
          Save
        </Action>
      </form>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(handleSubmit).not.toHaveBeenCalled()
  })

  describe('external links', () => {
    it('adds target and rel attributes when external is true', () => {
      render(
        <Action href="https://example.com" external>
          External
        </Action>,
      )
      const link = screen.getByRole('link', { name: 'External' })
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    })

    it('does not add target or rel when external is false', () => {
      render(<Action href="https://example.com">Internal</Action>)
      const link = screen.getByRole('link', { name: 'Internal' })
      expect(link).not.toHaveAttribute('target')
      expect(link).not.toHaveAttribute('rel')
    })
  })

  describe('disabled semantics', () => {
    it('real <button disabled> when disabled + onClick', () => {
      render(<Action disabled>Off</Action>)
      expect(screen.getByRole('button')).toBeDisabled()
    })

    it('renders a non-clickable, non-navigable <button> (not an <a>) when disabled + to', () => {
      renderWithRouter(
        <Action to="/foo" disabled>
          Off
        </Action>,
      )

      const el = screen.getByRole('button', { name: 'Off' })
      expect(el.tagName).toBe('BUTTON')
      expect(el).toBeDisabled()
      expect(el).toHaveAttribute('aria-disabled', 'true')
    })

    it('exposes an accessible name on a disabled `to` control via its role (icon-only / ambiguous-text links)', () => {
      renderWithRouter(
        <Action to="/foo" disabled aria-label="Delete plant">
          <span aria-hidden="true">🗑</span>
        </Action>,
      )

      // getByRole models how assistive tech computes the accessible name —
      // unlike a raw aria-label attribute check, this fails if the element's
      // role doesn't support naming (e.g. a bare <span role="generic">).
      expect(screen.getByRole('button', { name: 'Delete plant' })).toBeInTheDocument()
    })

    it('does not fire onClick when disabled + to (clicking the button)', async () => {
      const handleClick = vi.fn()
      renderWithRouter(
        <Action to="/foo" disabled onClick={handleClick}>
          Off
        </Action>,
      )

      await userEvent.click(screen.getByRole('button', { name: 'Off' }))
      expect(handleClick).not.toHaveBeenCalled()
    })

    it('exposes an accessible name on a disabled `href` control via its role (icon-only / ambiguous-text links)', () => {
      render(
        <Action href="https://example.com" disabled aria-label="External docs">
          <span aria-hidden="true">↗</span>
        </Action>,
      )

      expect(screen.getByRole('button', { name: 'External docs' })).toBeInTheDocument()
    })

    it('does not fire onClick when disabled + href (clicking the button)', async () => {
      const handleClick = vi.fn()
      render(
        <Action href="https://example.com" disabled onClick={handleClick}>
          Off
        </Action>,
      )

      await userEvent.click(screen.getByRole('button', { name: 'Off' }))
      expect(handleClick).not.toHaveBeenCalled()
    })
  })

  describe('onClick forwarding on link branches', () => {
    it('fires onClick when rendered with `to`', async () => {
      const handleClick = vi.fn()
      renderWithRouter(
        <Action to="/foo" onClick={handleClick}>
          Go
        </Action>,
      )

      await userEvent.click(screen.getByRole('link', { name: 'Go' }))
      expect(handleClick).toHaveBeenCalledOnce()
    })

    it('fires onClick when rendered with `href`', async () => {
      // preventDefault avoids jsdom's "Not implemented: navigation" noise
      // for a real cross-document href; the assertion only cares that the
      // handler fires before navigation would occur.
      const handleClick = vi.fn((event) => event.preventDefault())
      render(
        <Action href="https://example.com" onClick={handleClick}>
          Docs
        </Action>,
      )

      await userEvent.click(screen.getByRole('link', { name: 'Docs' }))
      expect(handleClick).toHaveBeenCalledOnce()
    })
  })

  describe('styling', () => {
    it('is the regular paper pill unless told otherwise', () => {
      render(<Action>Hello</Action>)
      expect(screen.getByRole('button')).toHaveClass('rounded-full', 'h-9', 'action-paper', 'text-ink')
    })

    it.each([
      ['paper', 'action-paper'],
      ['paper-danger', 'action-paper'],
      ['primary', 'bg-[image:var(--gradient-brand)]'],
      ['danger', 'bg-coral-deep'],
      ['quiet', 'text-emerald'],
    ] as const)('keeps one shape at both sizes for %s', (variant, colour) => {
      render(
        <>
          <Action variant={variant}>Regular</Action>
          <Action variant={variant} size="sm">
            Small
          </Action>
        </>,
      )
      expect(screen.getByRole('button', { name: 'Regular' })).toHaveClass('rounded-full', 'h-9', 'px-4', colour)
      expect(screen.getByRole('button', { name: 'Small' })).toHaveClass('rounded-full', 'h-7', 'px-3.5', colour)
    })

    it('lifts on hover only while it can be used', () => {
      render(<Action variant="primary">Save</Action>)
      expect(screen.getByRole('button').className).toContain('hover:not-disabled:not-aria-disabled:shadow-')

      const paper = css.split('@utility action-paper {')[1]?.split('\n}\n')[0] ?? ''
      expect(paper).toContain('&:hover:not(:where(:disabled, [aria-disabled="true"]))')
    })

    it('looks the same as a link and as a button', () => {
      renderWithRouter(
        <>
          <Action>Button</Action>
          <Action to="/foo">Link</Action>
        </>,
      )
      expect(screen.getByRole('link')).toHaveClass('rounded-full', 'h-9', 'action-paper')
    })

    it('merges user-provided className with variant classes', () => {
      render(
        <Action variant="primary" className="extra-class" aria-label="Test">
          Save
        </Action>,
      )
      expect(screen.getByRole('button', { name: 'Test' })).toHaveClass('extra-class', 'rounded-full')
    })

    it('variant="unstyled" skips variant classes but keeps the focus-visible ring', () => {
      render(
        <Action variant="unstyled" className="only-mine">
          Bare
        </Action>,
      )
      const button = screen.getByRole('button')
      expect(button).toHaveClass('only-mine')
      expect(button.className).not.toContain('rounded-full')
      expect(button.className).not.toContain('bg-[image:')
      // Focus-visible ring is applied universally — unstyled consumers used
      // to duplicate it in their own className; now they inherit it.
      expect(button.className).toContain('focus-visible:ring')
    })

    it('draws the focus ring solid, in a colour that contrasts with the fill', () => {
      render(
        <>
          <Action variant="primary">Save</Action>
          <Action>Cancel</Action>
        </>,
      )
      expect(screen.getByRole('button', { name: 'Save' })).toHaveClass('focus-visible:ring-paper')
      expect(screen.getByRole('button', { name: 'Cancel' })).toHaveClass('focus-visible:ring-emerald')
      expect(screen.getByRole('button', { name: 'Cancel' }).className).not.toMatch(/focus-visible:ring-emerald\//)
    })

    it('variant="unstyled" skips the default disabled:opacity-60 so consumers can style "disabled" themselves', () => {
      render(
        <Action variant="unstyled" disabled>
          Bare
        </Action>,
      )
      const button = screen.getByRole('button')
      // Unstyled consumers (e.g. TaskRow's leaf-filled done state) define
      // their own disabled appearance; the default 60%-opacity grey would
      // fight them.
      expect(button.className).not.toContain('disabled:opacity-60')
    })
  })

  describe('passthrough props', () => {
    it('forwards arbitrary props (id, data-*, aria-label) via ...kwargs', () => {
      render(
        <Action id="my-action" data-testid="action-1" aria-label="Pressable">
          <span>+</span>
        </Action>,
      )
      const button = screen.getByTestId('action-1')
      expect(button).toHaveAttribute('id', 'my-action')
      expect(button).toHaveAttribute('aria-label', 'Pressable')
    })
  })

  describe('variant="link"', () => {
    it('draws emerald text underlined on hover by default, and keeps the focus ring', () => {
      renderWithRouter(
        <Action to="/forgot-password" variant="link">
          Forgot password?
        </Action>,
      )
      const link = screen.getByRole('link', { name: 'Forgot password?' })
      expect(link.className).toMatch(/\btext-emerald\b/)
      expect(link.className).toMatch(/\bhover:underline\b/)
      expect(link.className).toMatch(/focus-visible:ring-emerald/)
    })

    it('takes a colour scheme and an underline style', () => {
      render(
        <Action variant="link" scheme="muted" underline="dotted" onClick={() => {}}>
          Clear all
        </Action>,
      )
      const button = screen.getByRole('button', { name: 'Clear all' })
      expect(button.className).toMatch(/\btext-ink-softer\b/)
      expect(button.className).toMatch(/hover:text-coral-deep/)
      expect(button.className).toMatch(/\bunderline decoration-dotted\b/)
    })

    it('can stay underlined in the surrounding text colour', () => {
      renderWithRouter(
        <Action to="#" variant="link" scheme="inherit" underline="always">
          Terms
        </Action>,
      )
      const link = screen.getByRole('link', { name: 'Terms' })
      expect(link.className).toMatch(/(^| )underline( |$)/)
      expect(link.className).toMatch(/hover:text-emerald/)
      expect(link.className).not.toMatch(/(^| )text-emerald( |$)/)
    })

    it('does not dim when disabled, like unstyled', () => {
      render(
        <Action variant="link" disabled onClick={() => {}}>
          Mark all as read
        </Action>,
      )
      expect(screen.getByRole('button', { name: 'Mark all as read' }).className).not.toMatch(/disabled:opacity-60/)
    })
  })

  describe('darkFill', () => {
    it('swaps the emerald ring for paper set behind a band of the fill', () => {
      render(
        <Action variant="unstyled" darkFill="emerald" className="bg-emerald" onClick={() => {}}>
          Selected
        </Action>,
      )
      const button = screen.getByRole('button', { name: 'Selected' })
      expect(button.className).toMatch(/focus-visible:ring-paper/)
      expect(button.className).toMatch(/focus-visible:ring-offset-2/)
      expect(button.className).toMatch(/focus-visible:ring-offset-emerald/)
      expect(button.className).not.toMatch(/focus-visible:ring-emerald/)
    })

    it('draws a coral fill an on-coral ring, since paper on coral is under 3:1', () => {
      render(
        <Action variant="unstyled" darkFill="coral" className="bg-coral" onClick={() => {}}>
          Late
        </Action>,
      )
      const button = screen.getByRole('button', { name: 'Late' })
      expect(button.className).toMatch(/focus-visible:ring-on-coral/)
      expect(button.className).not.toMatch(/focus-visible:ring-paper/)
    })

    it('does not reach the DOM as an attribute', () => {
      render(
        <Action variant="unstyled" darkFill="emerald" onClick={() => {}}>
          Dark
        </Action>,
      )
      expect(screen.getByRole('button', { name: 'Dark' })).not.toHaveAttribute('darkFill')
    })
  })
})
