import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import FieldReveal from '../../../src/components/form/FieldReveal'

describe('FieldReveal', () => {
  it('shows the field while it applies and removes it after the fade', async () => {
    const { rerender } = render(<FieldReveal show={false}>Current password</FieldReveal>)
    expect(screen.queryByText('Current password')).not.toBeInTheDocument()

    rerender(<FieldReveal show>Current password</FieldReveal>)
    expect(screen.getByText('Current password')).toBeInTheDocument()

    rerender(<FieldReveal show={false}>Current password</FieldReveal>)
    await waitFor(() => expect(screen.queryByText('Current password')).not.toBeInTheDocument())
  })
})
