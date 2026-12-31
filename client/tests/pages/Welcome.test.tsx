import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../../src/api/client'
import { ToastProvider } from '../../src/context/ToastContext'
import { VisitProvider } from '../../src/context/VisitContext'
import { useVisit } from '../../src/hooks/useVisit'
import Welcome from '../../src/pages/Welcome'

vi.mock('../../src/api/client', () => ({ request: vi.fn() }))

import type { User } from '../../src/types/user'

type MockUser = Pick<User, 'name' | 'onboarded' | 'onboarding_intent' | 'onboarding_step_reached'>

const NEW_USER: MockUser = {
  name: 'Rob Turner',
  onboarded: false,
  onboarding_intent: null,
  onboarding_step_reached: 0,
}
let mockUser = NEW_USER
const updateUser = vi.fn()
const markOnboarded = vi.fn()

vi.mock('../../src/hooks/useAuth', () => ({
  useAuth: () => ({ user: mockUser, updateUser, markOnboarded }),
}))

function HomeStandIn() {
  const { hasJustArrived } = useVisit()
  return (
    <>
      <p>Today page</p>
      {hasJustArrived && <p>Just arrived</p>}
    </>
  )
}

function renderWizardAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <VisitProvider>
          <ToastProvider>
            <Routes>
              <Route path="/welcome/:step?" element={<Welcome />} />
              <Route path="/" element={<HomeStandIn />} />
            </Routes>
          </ToastProvider>
        </VisitProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  mockUser = NEW_USER
  updateUser.mockReset().mockResolvedValue({})
  markOnboarded.mockReset().mockResolvedValue(undefined)
})

describe('Welcome loading', () => {
  it('keeps the wizard card up and shows step placeholders while a resumed step waits on spaces', () => {
    vi.mocked(request).mockReturnValue(new Promise(() => {}))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/welcome/species']}>
          <VisitProvider>
            <ToastProvider>
              <Routes>
                <Route path="/welcome/:step?" element={<Welcome />} />
              </Routes>
            </ToastProvider>
          </VisitProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading your spaces…')
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })
})

describe('Welcome progress', () => {
  it('records a step the user reaches for the first time', async () => {
    vi.mocked(request).mockResolvedValue([])
    mockUser = { ...mockUser, onboarding_intent: 'forgetful', onboarding_step_reached: 6 }
    renderWizardAt('/welcome/journal')

    fireEvent.click(screen.getByRole('button', { name: 'Continue →' }))

    await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ onboarding_step_reached: 7 }))
  })

  it('keeps the furthest step when the user walks back through it', async () => {
    vi.mocked(request).mockResolvedValue([])
    mockUser = { ...mockUser, onboarding_intent: 'forgetful', onboarding_step_reached: 7 }
    renderWizardAt('/welcome/journal')

    fireEvent.click(screen.getByRole('button', { name: 'Continue →' }))

    expect(await screen.findByText(/all set/)).toBeInTheDocument()
    expect(updateUser).not.toHaveBeenCalled()
  })

  it('keeps the furthest step when the intent is changed', async () => {
    vi.mocked(request).mockResolvedValue([])
    mockUser = { ...mockUser, onboarding_intent: 'forgetful', onboarding_step_reached: 5 }
    renderWizardAt('/welcome/intent')

    fireEvent.click(screen.getByRole('radio', { name: /browsing/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue →' }))

    await waitFor(() =>
      expect(updateUser).toHaveBeenCalledWith({ onboarding_intent: 'browsing', onboarding_step_reached: 5 }),
    )
  })
})

describe('Welcome finish', () => {
  it('lands a sick_plant user on Today with a note that Plant Doctor is coming', async () => {
    vi.mocked(request).mockResolvedValue([])
    mockUser = { ...mockUser, onboarding_intent: 'sick_plant', onboarding_step_reached: 7 }
    renderWizardAt('/welcome/done')

    fireEvent.click(screen.getByRole('button', { name: /Check on your plant/ }))

    expect(await screen.findByText('Today page')).toBeInTheDocument()
    expect(markOnboarded).toHaveBeenCalled()
    expect(screen.getByText(/Plant Doctor is on its way/)).toBeInTheDocument()
    expect(screen.getByText('Just arrived')).toBeInTheDocument()
  })
})

describe('Welcome resume', () => {
  it('sends a returning user who opens /welcome to the step they reached', async () => {
    vi.mocked(request).mockResolvedValue([])
    mockUser = { ...mockUser, onboarding_intent: 'forgetful', onboarding_step_reached: 5 }
    renderWizardAt('/welcome')

    expect(await screen.findByRole('heading', { level: 1, name: /This is your streak/i })).toBeInTheDocument()
  })

  it('shows Step 0 to someone who has not started', () => {
    vi.mocked(request).mockResolvedValue([])
    renderWizardAt('/welcome')

    expect(screen.getByRole('button', { name: /Let's meet them/i })).toBeInTheDocument()
  })

  it('lets a returning user walk Back to Step 0 without bouncing forward', async () => {
    vi.mocked(request).mockResolvedValue([])
    mockUser = { ...mockUser, onboarding_intent: 'forgetful', onboarding_step_reached: 5 }
    renderWizardAt('/welcome/intent')

    fireEvent.click(screen.getByRole('button', { name: /Back/i }))

    expect(await screen.findByRole('button', { name: /Let's meet them/i })).toBeInTheDocument()
  })
})
