import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ProtectedRoute from '../../src/components/ProtectedRoute'
import type { useAuth } from '../../src/hooks/useAuth'
import type { OnboardingIntent, User } from '../../src/types/user'

let mockUser: Partial<User> | null = null
let mockLoading = false

vi.mock('../../src/hooks/useAuth', (): { useAuth: () => Pick<ReturnType<typeof useAuth>, 'user' | 'loading'> } => ({
  useAuth: () => ({ user: mockUser as User | null, loading: mockLoading }),
}))

function renderToday() {
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <p>Today</p>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<p>Login page</p>} />
        <Route path="/welcome" element={<p>Welcome screen</p>} />
        <Route path="/welcome/species" element={<p>Plants step</p>} />
        <Route path="/welcome/journal" element={<p>Journal step</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

function unfinishedUser(stepReached: number, intent: OnboardingIntent | null = null): Partial<User> {
  return { id: 1, onboarded: false, onboarding_step_reached: stepReached, onboarding_intent: intent }
}

describe('ProtectedRoute', () => {
  afterEach(() => {
    mockLoading = false
  })

  it('shows a spinner while the session loads', () => {
    mockUser = null
    mockLoading = true
    renderToday()

    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
    expect(screen.queryByText('Login page')).not.toBeInTheDocument()
  })

  it('sends a signed-out visitor to login', () => {
    mockUser = null
    renderToday()

    expect(screen.getByText('Login page')).toBeInTheDocument()
  })

  it('sends an unfinished user back to the step they reached', () => {
    mockUser = unfinishedUser(3, 'forgetful')
    renderToday()

    expect(screen.getByText('Plants step')).toBeInTheDocument()
  })

  it('resumes past a step the intent skips', () => {
    mockUser = unfinishedUser(4, 'sick_plant')
    renderToday()

    expect(screen.getByText('Journal step')).toBeInTheDocument()
  })

  it('starts a user who never left the welcome screen there', () => {
    mockUser = unfinishedUser(0)
    renderToday()

    expect(screen.getByText('Welcome screen')).toBeInTheDocument()
  })

  it('lets an onboarded user through', () => {
    mockUser = { ...unfinishedUser(7), onboarded: true }
    renderToday()

    expect(screen.getByText('Today')).toBeInTheDocument()
  })
})
