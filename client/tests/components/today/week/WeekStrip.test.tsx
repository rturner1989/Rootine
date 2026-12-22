import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type * as WeatherIconModule from '../../../../src/components/today/WeatherIcon'
import type { useWeather } from '../../../../src/hooks/useWeather'

const { week, todayKey } = vi.hoisted(() => {
  const isoLocal = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const days = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(start)
    date.setDate(start.getDate() + offset)
    return { date: isoLocal(date), scheme: 'sun', icon: 'clear', icon_name: 'clear', label: 'Sunny', temperature: 20 }
  })
  return { week: days, todayKey: isoLocal(start) }
})

const weatherState = vi.hoisted(() => ({ isLoading: false }))
const userToday = vi.hoisted(() => ({ day: '' }))

vi.mock('../../../../src/hooks/useToday', () => ({ useToday: () => userToday.day || todayKey }))

// WeekStrip only reads `week` and `isLoading` off useWeather's return value.
vi.mock(
  '../../../../src/hooks/useWeather',
  (): { useWeather: () => Pick<ReturnType<typeof useWeather>, 'week' | 'isLoading'> } => ({
    useWeather: () => (weatherState.isLoading ? { week: [], isLoading: true } : { week, isLoading: false }),
  }),
)
vi.mock('../../../../src/components/today/WeatherIcon', (): typeof WeatherIconModule => ({
  default: () => <span data-testid="wx" />,
}))

import WeekStrip from '../../../../src/components/today/week/WeekStrip'

function renderStrip() {
  return render(
    <WeekStrip tasksByDay={{ [todayKey]: { water: 2, feed: 1 } }} selectedDate={todayKey} onSelectDate={vi.fn()} />,
  )
}

describe('WeekStrip', () => {
  it('shows seven placeholder days while the forecast loads', () => {
    weatherState.isLoading = true
    try {
      renderStrip()
      expect(screen.getByRole('status')).toHaveTextContent('Loading this week…')
      expect(screen.queryAllByRole('button')).toHaveLength(0)
      expect(document.querySelectorAll('[aria-busy="true"] > div')).toHaveLength(7)
    } finally {
      weatherState.isLoading = false
    }
  })

  it('labels the current day "Today" with an emerald today-ring (no coral dot)', () => {
    const { container } = renderStrip()
    expect(screen.getByText('Today')).toBeInTheDocument()

    const todayButton = screen.getByRole('button', { name: /today/i })
    expect(todayButton.className).toContain('ring-emerald/40')

    // The old coral "today" dot is retired — coral is reserved for overdue.
    expect(container.querySelector('.bg-coral')).toBeNull()
  })

  it('counts the care due in the chip label, one or many', () => {
    renderStrip()
    const todayButton = screen.getByRole('button', { name: /today/i })
    expect(todayButton).toHaveAccessibleName(/ · today · 2 watering tasks · 1 feeding task$/)
  })

  it("marks the user's today, not the browser's, when the two disagree", () => {
    userToday.day = week[1].date
    try {
      renderStrip()
      const todayButton = screen.getByRole('button', { name: /today/i })
      expect(todayButton).toHaveAccessibleName(new RegExp(`· ${Number(week[1].date.slice(8))} · today`))
      expect(screen.getAllByText('Today')).toHaveLength(1)
    } finally {
      userToday.day = ''
    }
  })

  it('renders task-count dots in the canonical care colours', () => {
    const { container } = renderStrip()
    expect(container.querySelector('.bg-water')).not.toBeNull()
    expect(container.querySelector('.bg-leaf')).not.toBeNull()
    expect(container.querySelector('.bg-water.border-water-edge')).not.toBeNull()
    expect(container.querySelector('.bg-leaf.border-leaf-deep')).not.toBeNull()
    // The old Today-strip colours are gone.
    expect(container.querySelector('.bg-sky-deep')).toBeNull()
    expect(container.querySelector('.bg-sunshine-deep')).toBeNull()
  })
})
