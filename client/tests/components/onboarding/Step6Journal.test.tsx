import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type * as ApiClientModule from '../../../src/api/client'
import { request } from '../../../src/api/client'
import Step6Journal from '../../../src/components/onboarding/Step6Journal'

vi.mock(
  '../../../src/api/client',
  (): Pick<typeof ApiClientModule, 'request'> => ({
    request: vi.fn(),
  }),
)

function renderStep() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <Step6Journal onBack={vi.fn()} onContinue={vi.fn()} />
    </QueryClientProvider>,
  )
}

describe('Step6Journal', () => {
  it("previews the real journal's entry kinds", () => {
    vi.mocked(request).mockReturnValue(new Promise(() => {}))
    renderStep()

    expect(screen.getByText('Added Monty to your collection')).toBeInTheDocument()
    expect(screen.getByText('First plant added')).toBeInTheDocument()
    expect(screen.getByText('Watered Monty')).toBeInTheDocument()
    expect(screen.getByText('Added a photo of Monty')).toBeInTheDocument()
    expect(screen.getByText('Fed Monty')).toBeInTheDocument()
  })

  it("shows the journal's tabs and nothing it doesn't have", () => {
    vi.mocked(request).mockReturnValue(new Promise(() => {}))
    renderStep()

    expect(screen.getByText('Journal entries')).toBeInTheDocument()
    expect(screen.getByText('Photos')).toBeInTheDocument()
    expect(screen.queryByText('Milestones')).toBeNull()
    expect(screen.queryByText('Album')).toBeNull()
    expect(screen.queryByText(/500ml/)).toBeNull()
  })
})
