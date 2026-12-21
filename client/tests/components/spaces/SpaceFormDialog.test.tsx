import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Space } from '../../../src/types/space'

vi.mock('../../../src/hooks/useSpaces', () => ({ useSpacePresets: () => ({ data: [] }) }))
vi.mock('../../../src/context/ToastContext', () => ({ useToast: () => ({ error: vi.fn(), success: vi.fn() }) }))

import SpaceFormDialog from '../../../src/components/spaces/SpaceFormDialog'

function buildSpace(overrides: Partial<Space> = {}): Space {
  return {
    id: 1,
    name: 'Living Room',
    icon: 'couch',
    category: 'indoor',
    light_level: 'medium',
    temperature_level: 'average',
    humidity_level: 'average',
    open_to_rain: true,
    archived_at: null,
    plants_count: 3,
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

function pickLight(level: string) {
  fireEvent.click(within(screen.getByRole('radiogroup', { name: /Light/ })).getByText(level))
}

const HINT = /re-plans watering and feeding/

describe('SpaceFormDialog — reschedule hint', () => {
  it('says the plants will be rescheduled once the environment changes', () => {
    render(<SpaceFormDialog open onClose={vi.fn()} onEdit={vi.fn()} space={buildSpace()} />)
    expect(screen.queryByText(HINT)).not.toBeInTheDocument()

    pickLight('Bright')

    expect(screen.getByRole('status')).toHaveTextContent(
      'Saving re-plans watering and feeding for the 3 plants in this space.',
    )
  })

  it('drops the hint when the environment is put back', () => {
    render(<SpaceFormDialog open onClose={vi.fn()} onEdit={vi.fn()} space={buildSpace()} />)
    pickLight('Bright')
    pickLight('Medium')
    expect(screen.queryByText(HINT)).not.toBeInTheDocument()
  })

  it('stays quiet for a rename, or a space with no plants to move', () => {
    render(<SpaceFormDialog open onClose={vi.fn()} onEdit={vi.fn()} space={buildSpace({ plants_count: 0 })} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Lounge' } })
    pickLight('Bright')
    expect(screen.queryByText(HINT)).not.toBeInTheDocument()
  })

  it('names a lone plant without a count', () => {
    render(<SpaceFormDialog open onClose={vi.fn()} onEdit={vi.fn()} space={buildSpace({ plants_count: 1 })} />)
    pickLight('Low')
    expect(screen.getByText(HINT)).toHaveTextContent('for the plant in this space')
  })
})

describe('SpaceFormDialog — open to rain', () => {
  const rainSwitch = () => screen.getByRole('switch', { name: 'Open to rain' })

  it('starts at the saved value, and saves what it shows', async () => {
    const onEdit = vi.fn()
    const balcony = buildSpace({ icon: 'balcony', category: 'outdoor', open_to_rain: false })
    render(<SpaceFormDialog open onClose={vi.fn()} onEdit={onEdit} space={balcony} />)
    expect(rainSwitch()).toHaveAttribute('aria-checked', 'false')
    expect(rainSwitch()).toHaveAccessibleDescription(/Rain waters the plants here/)

    fireEvent.click(rainSwitch())
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(onEdit).toHaveBeenCalledWith(1, expect.objectContaining({ open_to_rain: true })))
  })

  it('is not shown for an indoor space', () => {
    render(<SpaceFormDialog open onClose={vi.fn()} onEdit={vi.fn()} space={buildSpace()} />)
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: 'Outdoor' }))
    expect(rainSwitch()).toHaveAttribute('aria-checked', 'true')
  })
})
