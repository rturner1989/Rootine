import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Tile from '../../../src/components/form/Tile'

describe('Tile', () => {
  it('names its remove button after the tile but keeps the tooltip short', () => {
    render(
      <Tile onRemove={() => {}} removeLabel="Remove Den">
        Den
      </Tile>,
    )
    const remove = screen.getByRole('button', { name: 'Remove Den' })
    fireEvent.mouseEnter(remove)
    expect(screen.getByRole('tooltip')).toHaveTextContent(/^Remove$/)
  })

  it('removes without also choosing the tile', () => {
    const onClick = vi.fn()
    const onRemove = vi.fn()
    render(
      <Tile onClick={onClick} onRemove={onRemove} removeLabel="Remove Den">
        Den
      </Tile>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Remove Den' }))
    expect(onRemove).toHaveBeenCalledOnce()
    expect(onClick).not.toHaveBeenCalled()
  })

  it('has no remove button without onRemove', () => {
    render(<Tile>Den</Tile>)
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument()
  })
})
