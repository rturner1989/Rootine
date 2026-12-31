import { startTransition, useEffect, useEffectEvent, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { type HouseFailure, withoutView } from '../utils/home/view'
import { useVisit } from './useVisit'

// Runs a try someone has asked for, from Home's notice or the menu. Home is the
// one that can, as only it reaches the 3D code (load). Leaving Home drops the
// answer, and coming back asks again.
//
// Safari remembers a file that failed to arrive for as long as the page is open,
// so another try there can never work. The toast offers a reload in place of
// doing one, which offline would leave the person with nothing.
export function useHouseRetry(load: () => Promise<HouseFailure | null>): void {
  const { isTryingHouse, failHouse, restoreHouse } = useVisit()
  const [searchParams, setSearchParams] = useSearchParams()
  const toast = useToast()
  const failedToastRef = useRef<number | null>(null)

  const settle = useEffectEvent((failure: HouseFailure | null) => {
    // The router changes the address in a transition. Together they land in one
    // render, or the notice would first turn into the one for a list asked for.
    if (!failure) {
      startTransition(() => {
        restoreHouse()
        if (searchParams.has('view')) setSearchParams(withoutView(searchParams), { replace: true })
      })
      return
    }

    failHouse(failure)
    if (failure === 'no-3d') {
      failedToastRef.current = toast.error("The house still can't be drawn here.")
      return
    }
    failedToastRef.current = toast.error('The house still would not load.', {
      action: { label: 'Reload', onClick: () => window.location.reload() },
    })
  })
  // Out of date once another try starts, or once Home has gone.
  const clearFailedToast = useEffectEvent(() => {
    if (failedToastRef.current !== null) toast.dismiss(failedToastRef.current)
    failedToastRef.current = null
  })
  const startLoading = useEffectEvent(() => load())

  useEffect(() => () => clearFailedToast(), [])

  useEffect(() => {
    if (!isTryingHouse) return

    let isCancelled = false
    clearFailedToast()
    startLoading().then((failure) => {
      if (!isCancelled) settle(failure)
    })
    return () => {
      isCancelled = true
    }
  }, [isTryingHouse])
}
