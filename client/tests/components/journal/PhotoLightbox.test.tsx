import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import PhotoLightbox from '../../../src/components/journal/PhotoLightbox'
import type { PhotoFeedItem } from '../../../src/types/plantPhoto'

const photo: PhotoFeedItem = {
  id: 1,
  image_url: '/photo.jpg',
  caption: 'New leaf',
  taken_at: '2026-12-18T10:00:00Z',
  plant: { id: 7, nickname: 'Monty' },
}

function renderLightbox(props: Partial<Parameters<typeof PhotoLightbox>[0]> = {}) {
  const handlers = { onClose: vi.fn(), onPrev: vi.fn(), onNext: vi.fn() }
  render(<PhotoLightbox photo={photo} hasPrev hasNext {...handlers} {...props} />)
  return handlers
}

describe('PhotoLightbox', () => {
  it('steps with the previous and next arrow buttons', () => {
    const { onPrev, onNext } = renderLightbox()

    fireEvent.click(screen.getByRole('button', { name: 'Previous photo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))

    expect(onPrev).toHaveBeenCalledTimes(1)
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('steps with the ArrowLeft and ArrowRight keys', () => {
    const { onPrev, onNext } = renderLightbox()

    fireEvent.keyDown(document, { key: 'ArrowLeft' })
    fireEvent.keyDown(document, { key: 'ArrowRight' })

    expect(onPrev).toHaveBeenCalledTimes(1)
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('hides the arrows and ignores the keys at either end', () => {
    const { onPrev, onNext } = renderLightbox({ hasPrev: false, hasNext: false })

    fireEvent.keyDown(document, { key: 'ArrowLeft' })
    fireEvent.keyDown(document, { key: 'ArrowRight' })

    expect(screen.queryByRole('button', { name: 'Previous photo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Next photo' })).not.toBeInTheDocument()
    expect(onPrev).not.toHaveBeenCalled()
    expect(onNext).not.toHaveBeenCalled()
  })

  it('keeps Tab inside', async () => {
    const user = userEvent.setup()
    renderLightbox()
    const controls = screen.getAllByRole('button')
    await waitFor(() => expect(screen.getByRole('button', { name: /^Close/ })).toHaveFocus())
    controls[controls.length - 1].focus()

    await user.tab()
    expect(controls[0]).toHaveFocus()
    await user.tab({ shift: true })
    expect(controls[controls.length - 1]).toHaveFocus()
  })

  it('closes on Escape and on the close button', () => {
    const { onClose } = renderLightbox()

    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Close photo' }))

    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
