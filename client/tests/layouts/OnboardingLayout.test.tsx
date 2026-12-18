import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { useAuth } from '../../src/hooks/useAuth'
import OnboardingLayout from '../../src/layouts/OnboardingLayout'
import type { OnboardingIntent, User } from '../../src/types/user'

let mockIntent: OnboardingIntent | null = null

vi.mock('../../src/hooks/useAuth', (): { useAuth: () => Pick<ReturnType<typeof useAuth>, 'user'> } => ({
  useAuth: () => ({ user: { onboarding_intent: mockIntent } as User }),
}))

function renderStep(slug: string) {
  render(
    <MemoryRouter initialEntries={[`/welcome/${slug}`]}>
      <Routes>
        <Route element={<OnboardingLayout />}>
          <Route path="/welcome/:step?" element={null} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('OnboardingLayout step label', () => {
  it('counts every step when the intent skips none', () => {
    mockIntent = 'forgetful'
    renderStep('journal')

    expect(screen.getByText('Step 6 of 7 · Journal')).toBeInTheDocument()
  })

  it('counts only the steps this intent shows', () => {
    mockIntent = 'sick_plant'
    renderStep('journal')

    expect(screen.getByText('Step 4 of 5 · Journal')).toBeInTheDocument()
  })

  it('numbers a step after a single skip', () => {
    mockIntent = 'browsing'
    renderStep('journal')

    expect(screen.getByText('Step 5 of 6 · Journal')).toBeInTheDocument()
  })
})
