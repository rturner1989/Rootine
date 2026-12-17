import { renderHook } from '@testing-library/react'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { useToast } from '../../src/context/ToastContext'
import type { useAuth } from '../../src/hooks/useAuth'
import { useSignOut } from '../../src/hooks/useSignOut'

const logout = vi.fn<() => Promise<boolean>>()
const success = vi.fn()
const warn = vi.fn()

vi.mock('../../src/hooks/useAuth', (): { useAuth: () => Pick<ReturnType<typeof useAuth>, 'logout'> } => ({
  useAuth: () => ({ logout }),
}))

vi.mock(
  '../../src/context/ToastContext',
  (): { useToast: () => Pick<ReturnType<typeof useToast>, 'success' | 'warn'> } => ({
    useToast: () => ({ success, warn }),
  }),
)

describe('useSignOut', () => {
  beforeEach(() => {
    logout.mockReset()
    success.mockReset()
    warn.mockReset()
  })

  it('confirms the logout when the server closed the session', async () => {
    logout.mockResolvedValue(true)
    const { result } = renderHook(() => useSignOut())

    await act(() => result.current())

    expect(success).toHaveBeenCalledWith('Logged out')
    expect(warn).not.toHaveBeenCalled()
  })

  it('says the server session is still open when it could not be closed', async () => {
    logout.mockResolvedValue(false)
    const { result } = renderHook(() => useSignOut())

    await act(() => result.current())

    expect(success).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ title: 'Signed out on this device' }))
  })
})
