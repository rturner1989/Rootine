import { vi } from 'vitest'
import type { SpaceActions } from '../../src/context/SpaceActionsContext'

// For a component drawn without Home, whose provider owns the real ones.
export function spaceActionsStub() {
  return { editSpace: vi.fn(), archiveSpace: vi.fn(), deleteSpace: vi.fn() } satisfies SpaceActions
}
