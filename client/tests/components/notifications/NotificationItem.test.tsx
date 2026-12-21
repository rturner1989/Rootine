import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import NotificationItem from '../../../src/components/notifications/NotificationItem'
import type { AppNotification } from '../../../src/types/notification'

const navigate = vi.fn()
const markRead = vi.fn()

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate,
}))

vi.mock('../../../src/hooks/useNotifications', () => ({
  useMarkNotificationRead: () => ({ mutate: markRead }),
}))

const CARE_DUE: AppNotification = {
  id: 1,
  kind: 'care_due_water',
  title: 'Monty needs water',
  meta: '3 days overdue',
  url: '/plants/12',
  params: { plant_nickname: 'Monty' },
  read_at: null,
  created_at: '2026-09-11T09:00:00Z',
}

const ACHIEVEMENT: AppNotification = {
  ...CARE_DUE,
  id: 2,
  kind: 'achievement',
  title: 'Achievement unlocked',
  meta: '💧 First care logged',
  url: null,
  params: { achievement_id: 4, label: 'First care logged', emoji: '💧' },
}

function renderItem(notification: AppNotification, onClose: () => void) {
  return render(<NotificationItem notification={notification} onClose={onClose} />)
}

beforeEach(() => {
  navigate.mockClear()
  markRead.mockClear()
})

describe('NotificationItem', () => {
  it('marks an unread notification read on click', async () => {
    renderItem(ACHIEVEMENT, vi.fn())

    await userEvent.click(screen.getByRole('button'))

    expect(markRead).toHaveBeenCalledWith(ACHIEVEMENT.id)
  })

  it('leaves the drawer open for a notification with nowhere to go', async () => {
    const onClose = vi.fn()
    renderItem(ACHIEVEMENT, onClose)

    await userEvent.click(screen.getByRole('button'))

    expect(navigate).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('navigates and closes the drawer when the notification has a url', async () => {
    const onClose = vi.fn()
    renderItem(CARE_DUE, onClose)

    await userEvent.click(screen.getByRole('button'))

    expect(navigate).toHaveBeenCalledWith(CARE_DUE.url)
    expect(onClose).toHaveBeenCalled()
  })

  it('does not re-mark a notification that is already read', async () => {
    renderItem({ ...ACHIEVEMENT, read_at: '2026-09-11T10:00:00Z' }, vi.fn())

    await userEvent.click(screen.getByRole('button'))

    expect(markRead).not.toHaveBeenCalled()
  })

  it('shows an achievement as an achievement, not as a plant', () => {
    renderItem(ACHIEVEMENT, vi.fn())

    expect(screen.getByText('Achievement unlocked')).toBeInTheDocument()
    expect(screen.getByText('First care logged')).toBeInTheDocument()
    expect(screen.getByText('💧')).toBeInTheDocument()
    expect(screen.queryByText('Plant')).not.toBeInTheDocument()
    expect(screen.queryByText('🌱')).not.toBeInTheDocument()
  })

  it('shows a rainy day as rain, and opens its link', async () => {
    const onClose = vi.fn()
    renderItem(
      {
        ...CARE_DUE,
        id: 3,
        kind: 'rain_day',
        title: 'Rain watered 3 plants',
        meta: 'Thu 10 Dec · 6.8 mm',
        url: '/journal',
        params: { rain_day_id: 31, fell_on: '2026-12-10', plant_count: 3, rainfall_mm: 6.8 },
      },
      onClose,
    )

    expect(screen.getByText('Rain')).toBeInTheDocument()
    expect(screen.getByText(/Thu 10 Dec · 6\.8 mm/)).toBeInTheDocument()
    expect(screen.getByText('🌧️')).toBeInTheDocument()
    expect(screen.queryByText('🌱')).not.toBeInTheDocument()

    await userEvent.click(screen.getByText('Rain watered 3 plants'))
    expect(navigate).toHaveBeenCalledWith('/journal')
    expect(onClose).toHaveBeenCalled()
  })

  it('shows a care row under its plant', () => {
    renderItem(CARE_DUE, vi.fn())

    expect(screen.getByText('Monty')).toBeInTheDocument()
    expect(screen.getByText('Monty needs water')).toBeInTheDocument()
    expect(screen.getByText('🌱')).toBeInTheDocument()
  })
})
