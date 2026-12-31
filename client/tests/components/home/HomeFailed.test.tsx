import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import HomeFailed from '../../../src/components/home/HomeFailed'

describe('HomeFailed', () => {
  it('says what happened, and Try again takes focus so Enter is enough', async () => {
    const onRetry = vi.fn()
    const headingRef = createRef<HTMLHeadingElement>()
    render(<HomeFailed onRetry={onRetry} headingRef={headingRef} />)

    expect(screen.getByRole('heading', { level: 1, name: 'The house would not open' })).toBe(headingRef.current)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus())

    await userEvent.keyboard('{Enter}')
    expect(onRetry).toHaveBeenCalledOnce()
  })
})
