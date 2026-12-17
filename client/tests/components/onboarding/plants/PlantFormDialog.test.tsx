import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import PlantFormDialog from '../../../../src/components/onboarding/plants/PlantFormDialog'
import { ToastProvider } from '../../../../src/context/ToastContext'
import { ValidationError } from '../../../../src/errors/ValidationError'
import type { Space } from '../../../../src/types/space'
import type { SpeciesIndexResult } from '../../../../src/types/species'

const SPECIES = { id: 1, common_name: 'Monstera', feeding_frequency_days: 14 } as unknown as SpeciesIndexResult
const SPACE = { id: 7, name: 'Living room' } as unknown as Space

describe('PlantFormDialog', () => {
  // api/client.ts camelCases a 422's keys, so a server rejection arrives as
  // lastWateredAt — the field must read that key, not the snake_case one.
  it('shows a server-rejected care date on its field', async () => {
    const onAdd = vi.fn().mockRejectedValue(new ValidationError({ lastWateredAt: "can't be in the future" }))
    render(
      <ToastProvider>
        <PlantFormDialog open onClose={vi.fn()} onAdd={onAdd} species={SPECIES} availableSpaces={[SPACE]} />
      </ToastProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Add plant' }))

    const watered = screen.getByLabelText(/When did you last water/)
    await waitFor(() => expect(watered).toHaveAttribute('aria-invalid', 'true'))
    expect(watered).toHaveAccessibleDescription("can't be in the future")
  })
})
