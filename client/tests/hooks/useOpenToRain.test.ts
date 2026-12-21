import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useOpenToRain } from '../../src/hooks/useOpenToRain'
import type { Space, SpaceIcon, SpacePreset } from '../../src/types/space'

const PRESETS: SpacePreset[] = [
  { name: 'Patio', icon: 'patio', category: 'outdoor', open_to_rain: true },
  { name: 'Greenhouse', icon: 'greenhouse', category: 'outdoor', open_to_rain: false },
]

const CLOSED_BALCONY: Space = {
  id: 1,
  name: 'Balcony',
  icon: 'balcony',
  category: 'outdoor',
  light_level: 'medium',
  temperature_level: 'average',
  humidity_level: 'average',
  open_to_rain: false,
  archived_at: null,
  plants_count: 0,
  created_at: '2026-12-01T00:00:00Z',
}

function renderSwitch(icon: SpaceIcon, { presets = PRESETS, space = null as Space | null } = {}) {
  return renderHook((props: { icon: SpaceIcon }) => useOpenToRain({ icon: props.icon, presets, space }), {
    initialProps: { icon },
  })
}

describe('useOpenToRain', () => {
  it('follows the icon while adding', () => {
    const { result, rerender } = renderSwitch('patio')
    expect(result.current.openToRain).toBe(true)

    rerender({ icon: 'greenhouse' })
    expect(result.current.openToRain).toBe(false)
  })

  it('goes back to the starting position when another icon is picked', () => {
    const { result, rerender } = renderSwitch('patio')
    act(() => result.current.setOpenToRain(false))
    expect(result.current.openToRain).toBe(false)

    rerender({ icon: 'balcony' })
    expect(result.current.openToRain).toBe(true)
  })

  it('keeps the choice for the icon it was made on', () => {
    const { result, rerender } = renderSwitch('patio')
    act(() => result.current.setOpenToRain(false))

    rerender({ icon: 'balcony' })
    rerender({ icon: 'patio' })

    expect(result.current.openToRain).toBe(false)
  })

  it('goes back to the saved value when editing, whatever the icon', () => {
    const { result, rerender } = renderSwitch('balcony', { space: CLOSED_BALCONY })
    act(() => result.current.setOpenToRain(true))
    expect(result.current.openToRain).toBe(true)

    rerender({ icon: 'patio' })
    expect(result.current.openToRain).toBe(false)
  })

  it('reads open until the presets have loaded', () => {
    expect(renderSwitch('greenhouse', { presets: [] }).result.current.openToRain).toBe(true)
  })
})
