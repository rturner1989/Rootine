import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ConfirmDialog from '../../../src/components/ui/ConfirmDialog'

describe('ConfirmDialog', () => {
  it('describes the dialog with its message so the consequence is announced', () => {
    render(
      <ConfirmDialog open onClose={() => {}} title="Delete Kitchen?" message="Kitchen will be removed." destructive />,
    )
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Kitchen will be removed.')
  })

  it('leaves the dialog undescribed when there is no message', () => {
    render(<ConfirmDialog open onClose={() => {}} title="Delete Kitchen?" />)
    expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-describedby')
  })
})
