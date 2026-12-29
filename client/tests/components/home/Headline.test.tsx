import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Headline from '../../../src/components/home/Headline'
import { homeRooms } from '../../../src/utils/home/rooms'
import { plantRecord, spaceRecord } from '../../helpers/records'

vi.mock('../../../src/hooks/useAuth', () => ({
  useAuth: () => ({ user: { name: 'Rob Turner', timezone: 'Pacific/Auckland' } }),
}))
vi.mock('../../../src/hooks/useAddSpace', () => ({ useAddSpace: () => ({ open: vi.fn() }) }))
vi.mock('../../../src/hooks/useProfile', () => ({ useProfile: () => ({ data: { stats: { care_streak_days: 5 } } }) }))

const late = plantRecord({ care_due: ['water'], days_until_water: -1 })

describe('Headline', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // Twelve hours ahead of UTC, so its day is not the device's.
  it.each([
    ['2026-06-10T23:59:00Z', 'Good morning, Rob · Thu 11 June'],
    ['2026-06-11T00:00:00Z', 'Good afternoon, Rob · Thu 11 June'],
    ['2026-06-11T05:00:00Z', 'Good evening, Rob · Thu 11 June'],
  ])("at %s greets by the profile's clock", (now, eyebrow) => {
    vi.setSystemTime(new Date(now))
    render(<Headline rooms={homeRooms([spaceRecord()], [late])} headingRef={{ current: null }} />)

    expect(screen.getByText(eyebrow)).toBeInTheDocument()
  })

  it('warns in coral when something is late, and says how the streak stands', () => {
    render(<Headline rooms={homeRooms([spaceRecord()], [late])} headingRef={{ current: null }} />)

    expect(screen.getByRole('heading', { level: 1, name: 'Monty needs you today.' })).toBeInTheDocument()
    expect(screen.getByText('needs you')).toHaveClass('text-coral-deep')
    expect(screen.getByText('One is overdue. Your 5-day care streak is still alive.')).toBeInTheDocument()
  })

  it('stays green when nothing needs you', () => {
    render(<Headline rooms={homeRooms([spaceRecord()], [plantRecord()])} headingRef={{ current: null }} />)

    expect(screen.getByText('needs you')).toHaveClass('text-emerald')
  })
})
