import { useToast } from '../context/ToastContext'
import { useAuth } from './useAuth'

export function useSignOut(): () => Promise<void> {
  const { logout } = useAuth()
  const toast = useToast()

  return async () => {
    const serverSessionClosed = await logout()
    if (serverSessionClosed) {
      toast.success('Logged out')
      return
    }

    toast.warn({
      title: 'Signed out on this device',
      meta: "We couldn't reach the server to close your session, so it stays valid until it expires.",
    })
  }
}
