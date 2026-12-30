import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ArchivedSpaces from '../../../src/components/spaces/ArchivedSpaces'
import type { Space } from '../../../src/types/space'
import { spaceRecord } from '../../helpers/records'

const { archived, useSpacesSpy } = vi.hoisted(() => ({
  archived: { current: [] as Space[] },
  useSpacesSpy: vi.fn(),
}))

vi.mock('../../../src/hooks/useSpaces', () => ({
  useSpaces: (options: unknown) => {
    useSpacesSpy(options)
    return { data: archived.current }
  },
}))

describe('ArchivedSpaces', () => {
  beforeEach(() => {
    archived.current = []
    useSpacesSpy.mockReset()
  })

  it('renders nothing when no space is archived', () => {
    const { container } = render(<ArchivedSpaces onOpen={vi.fn()} />)

    expect(useSpacesSpy).toHaveBeenCalledWith({ scope: 'archived' })
    expect(container).toBeEmptyDOMElement()
  })

  it('counts the archived spaces on a button that opens their dialog', () => {
    archived.current = [spaceRecord({ id: 1, name: 'Kitchen' }), spaceRecord({ id: 2, name: 'Study' })]
    const onOpen = vi.fn()
    render(<ArchivedSpaces onOpen={onOpen} />)

    const button = screen.getByRole('button', { name: 'Archived spaces · 2' })
    expect(button).toHaveAttribute('aria-haspopup', 'dialog')
    fireEvent.click(button)
    expect(onOpen).toHaveBeenCalledOnce()
  })
})
