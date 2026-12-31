import { faXmark } from '@fortawesome/free-solid-svg-icons'
import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import type { CSSProperties } from 'react'
import { fadeOnly, TRANSITION } from '../../utils/motion'
import Action from './Action'
import ActionIcon from './ActionIcon'

const TOAST_MOTION = {
  initial: { opacity: 0, x: 60 },
  animate: { opacity: 1, x: 0, y: 0 },
  exit: { opacity: 0, y: 24, transition: TRANSITION.largeExit },
  transition: TRANSITION.large,
}

const KIND_STYLES = {
  success: {
    chipBg: 'bg-[image:var(--gradient-toast-success)]',
    chipText: 'text-paper',
    glyph: '✓',
    emColor: 'var(--emerald)',
    role: 'status',
    ariaLive: 'polite',
  },
  error: {
    chipBg: 'bg-[image:var(--gradient-toast-error)]',
    chipText: 'text-paper',
    glyph: '!',
    emColor: 'var(--coral-deep)',
    role: 'alert',
    ariaLive: 'assertive',
  },
  warn: {
    chipBg: 'bg-[image:var(--gradient-toast-warn)]',
    chipText: 'text-paper',
    glyph: '⏱',
    emColor: 'var(--sunshine-deep)',
    role: 'alert',
    ariaLive: 'assertive',
  },
  info: {
    chipBg: 'bg-[image:var(--gradient-toast-info)]',
    chipText: 'text-paper',
    glyph: 'i',
    emColor: 'var(--sky-deep)',
    role: 'status',
    ariaLive: 'polite',
  },
  undo: {
    chipBg: 'bg-[image:var(--gradient-toast-undo)]',
    chipText: 'text-forest',
    glyph: '↩',
    emColor: 'var(--forest)',
    role: 'status',
    ariaLive: 'polite',
  },
  loading: {
    chipBg: 'bg-paper-deep',
    chipText: 'text-ink-soft',
    glyph: null,
    emColor: 'var(--emerald)',
    role: 'status',
    ariaLive: 'polite',
  },
} as const satisfies Record<
  string,
  { chipBg: string; chipText: string; glyph: string | null; emColor: string; role: string; ariaLive: string }
>

export type ToastKind = keyof typeof KIND_STYLES

type ToastStyleRecipe = (typeof KIND_STYLES)[ToastKind]

export type ToastAction = {
  label: string
  onClick: () => void
}

export type ToastItem = {
  id: number
  kind: ToastKind
  title?: string
  meta?: string
  action?: ToastAction
}

const CHIP_SHADOW =
  'shadow-[0_6px_14px_-4px_rgba(11,58,26,0.3),inset_0_1px_0_rgba(255,255,255,0.3),inset_0_0_0_1px_rgba(11,58,26,0.08)]'

type ChipProps = {
  kind: ToastKind
  styles: ToastStyleRecipe
}

function Chip({ kind, styles }: ChipProps) {
  if (kind === 'loading') {
    return (
      <div className={`relative w-9 h-9 rounded-full flex-shrink-0 ${styles.chipBg}`} aria-hidden="true">
        <div className="absolute inset-[7px] rounded-full border-[2.5px] border-ink/15 border-t-emerald toast-chip-spin" />
      </div>
    )
  }

  return (
    <div
      className={`toast-chip-highlight w-9 h-9 rounded-full flex-shrink-0 flex items-center justify-center text-base font-extrabold ${CHIP_SHADOW} ${styles.chipBg} ${styles.chipText}`}
      aria-hidden="true"
    >
      <span className="relative z-10">{styles.glyph}</span>
    </div>
  )
}

type ToastProps = {
  id: number
  kind: ToastKind
  title?: string
  meta?: string
  action?: ToastAction
  onDismiss: (id: number) => void
  styles: ToastStyleRecipe
}

function Toast({ id, kind, title, meta, action, onDismiss, styles }: ToastProps) {
  const dismissable = kind !== 'loading'

  // CSSProperties doesn't model custom properties; the cast on `style` only
  // satisfies the type, it doesn't bypass any check on the value.
  return (
    <div
      role={styles.role}
      aria-live={styles.ariaLive}
      className="glass-card flex items-center gap-3 pl-2.5 pr-3.5 py-2.5 rounded-md w-[360px] text-[13px] text-ink"
      style={{ '--toast-em-color': styles.emColor } as CSSProperties}
    >
      <Chip kind={kind} styles={styles} />

      <div className="flex-1 min-w-0 pr-1">
        <div className="font-extrabold leading-tight line-clamp-3 [overflow-wrap:anywhere]">{title}</div>
        {meta && <div className="font-display italic text-[12px] text-ink-soft mt-0.5">{meta}</div>}
      </div>

      {action && (
        <Action size="sm" onClick={action.onClick} className="shrink-0">
          {action.label}
        </Action>
      )}

      {dismissable && (
        <ActionIcon icon={faXmark} label="Dismiss" tooltip={false} onClick={() => onDismiss(id)} className="shrink-0" />
      )}
    </div>
  )
}

export type ToastContainerProps = {
  toasts: ToastItem[]
  onDismiss: (id: number) => void
}

export default function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  const toastMotion = useReducedMotionConfig() ? fadeOnly(TOAST_MOTION) : TOAST_MOTION
  return (
    <div className="fixed right-4 bottom-4 z-50 flex flex-col gap-2.5 items-end pointer-events-none">
      <AnimatePresence>
        {toasts.map((toastItem) => {
          const styles = KIND_STYLES[toastItem.kind] ?? KIND_STYLES.info
          return (
            <motion.div key={toastItem.id} layout className="pointer-events-auto w-[360px]" {...toastMotion}>
              <Toast
                id={toastItem.id}
                kind={toastItem.kind}
                title={toastItem.title}
                meta={toastItem.meta}
                action={toastItem.action}
                onDismiss={onDismiss}
                styles={styles}
              />
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
