import { createContext, type Dispatch, type ReactNode, type SetStateAction, useContext, useState } from 'react'
import ToastContainer from '../components/ui/Toast'

type ToastKind = 'success' | 'warn' | 'info' | 'undo' | 'error' | 'loading'

type ToastAction = {
  label: string
  onClick: () => void
}

type ToastOptions = {
  kind?: ToastKind
  title?: string
  meta?: string
  action?: ToastAction
  duration?: number
}

type ToastItem = {
  id: number
  kind: ToastKind
  title?: string
  meta?: string
  action?: ToastAction
  duration: number
}

type FireToast = (stringOrOptions: string | ToastOptions, extraOptions?: ToastOptions) => number

type ToastContextValue = {
  show: FireToast
  dismiss: (id: number) => void
  dismissAll: () => void
  resolve: (id: number, options?: string | ToastOptions) => void
  success: FireToast
  error: FireToast
  warn: FireToast
  warning: FireToast
  info: FireToast
  undo: FireToast
  loading: FireToast
}

const ToastContext = createContext<ToastContextValue | null>(null)

const KIND_DURATIONS: Record<ToastKind, number> = {
  success: 4000,
  warn: 7000,
  info: 5000,
  undo: 6000,
  error: 0,
  loading: 0,
}

const STACK_LIMIT = 3
const STICKY_KINDS = new Set<ToastKind>(['error', 'loading'])

function normalize(stringOrOptions: string | ToastOptions | undefined, extraOptions?: ToastOptions): ToastOptions {
  if (typeof stringOrOptions === 'string') {
    return { ...(extraOptions ?? {}), title: stringOrOptions }
  }
  return stringOrOptions ?? {}
}

function durationFor(kind: ToastKind, override?: number): number {
  if (override !== undefined) return override
  return KIND_DURATIONS[kind] ?? 0
}

// Everything that fires or clears a toast, made once for the provider's life.
// Made during render instead, they would be new functions each time a toast
// came or went, and re-render every component that can fire one.
function createToaster(setToasts: Dispatch<SetStateAction<ToastItem[]>>): ToastContextValue {
  const timers = new Map<number, ReturnType<typeof setTimeout>>()
  let nextId = 0

  function clearTimer(id: number) {
    clearTimeout(timers.get(id))
    timers.delete(id)
  }

  function dismiss(id: number) {
    clearTimer(id)
    setToasts((current) => current.filter((toastItem) => toastItem.id !== id))
  }

  function dismissAll() {
    for (const timer of timers.values()) clearTimeout(timer)
    timers.clear()
    setToasts([])
  }

  function scheduleAutoDismiss(id: number, duration: number) {
    clearTimer(id)
    if (duration <= 0) return

    timers.set(
      id,
      setTimeout(() => dismiss(id), duration),
    )
  }

  function showToast(options: ToastOptions): number {
    const { kind = 'info', title, meta, action } = options
    const duration = durationFor(kind, options.duration)
    const id = nextId++
    const incoming: ToastItem = { id, kind, title, meta, action, duration }

    setToasts((current) => {
      const next = [...current, incoming]
      if (next.length <= STACK_LIMIT) return next
      // Stack at cap — trim oldest non-sticky toast. Errors + loading
      // toasts are exempt so the user never loses an unresolved problem
      // message to a flood of background success pings.
      const trimIndex = next.findIndex((toastItem) => !STICKY_KINDS.has(toastItem.kind))
      if (trimIndex === -1) return next
      clearTimer(next[trimIndex].id)
      return next.filter((_, index) => index !== trimIndex)
    })

    scheduleAutoDismiss(id, duration)
    return id
  }

  function resolve(id: number, options?: string | ToastOptions) {
    const opts = normalize(options)
    const kind = opts.kind ?? 'success'
    const duration = durationFor(kind, opts.duration)
    setToasts((current) =>
      current.map((toastItem) =>
        toastItem.id === id
          ? {
              ...toastItem,
              kind,
              title: opts.title ?? toastItem.title,
              meta: opts.meta,
              action: opts.action,
              duration,
            }
          : toastItem,
      ),
    )
    scheduleAutoDismiss(id, duration)
  }

  const fireKind =
    (kind: ToastKind): FireToast =>
    (stringOrOptions, extraOptions) =>
      showToast({ ...normalize(stringOrOptions, extraOptions), kind })

  return {
    show: (stringOrOptions, extraOptions) => showToast(normalize(stringOrOptions, extraOptions)),
    dismiss,
    dismissAll,
    resolve,
    success: fireKind('success'),
    error: fireKind('error'),
    warn: fireKind('warn'),
    warning: fireKind('warn'),
    info: fireKind('info'),
    undo: fireKind('undo'),
    loading: fireKind('loading'),
  }
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [toast] = useState(() => createToaster(setToasts))

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={toast.dismiss} />
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return context
}
