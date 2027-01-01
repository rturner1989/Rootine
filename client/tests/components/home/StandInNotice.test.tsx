import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import StandInNotice, { type StandInNoticeProps } from '../../../src/components/home/StandInNotice'

function renderNotice(props: Pick<StandInNoticeProps, 'reason'> & Partial<StandInNoticeProps>) {
  const onTry = vi.fn()
  const onBack = vi.fn()
  render(<StandInNotice isTrying={false} onTry={onTry} onBack={onBack} ref={createRef()} {...props} />, {
    wrapper: MemoryRouter,
  })
  return { onTry, onBack }
}

describe('StandInNotice', () => {
  it.each([
    [
      'no-3d',
      "The house can't be drawn here. This browser isn't giving us 3D graphics, so this is the simple view for now.",
    ],
    ['not-loaded', 'The house would not load. This is the simple view for now.'],
    ['lost', 'The house stopped drawing. This is the simple view for now.'],
  ] as const)('says why for %s, and offers another try', async (reason, words) => {
    const { onTry } = renderNotice({ reason })
    expect(screen.getByRole('status')).toHaveTextContent(`${words} Your home view is still set to House.`)

    await userEvent.click(screen.getByRole('button', { name: 'Try the house again' }))
    expect(onTry).toHaveBeenCalledOnce()
  })

  it('offers only the way back for a list that was asked for', async () => {
    const { onBack } = renderNotice({ reason: 'asked' })

    expect(screen.getByRole('status')).toHaveTextContent(
      'This is the simple view for now. Your home view is still set to House.',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Back to the house' }))
    expect(onBack).toHaveBeenCalledOnce()
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })

  it('takes no second press while a try is on its way', async () => {
    const { onTry } = renderNotice({ reason: 'lost', isTrying: true })

    await userEvent.click(screen.getByRole('button', { name: 'Try the house again' }))
    expect(onTry).not.toHaveBeenCalled()
  })
})
