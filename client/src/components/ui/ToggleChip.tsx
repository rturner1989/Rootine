import type { ReactNode } from 'react'
import Action from './Action'

const BASE = 'inline-flex items-center rounded-full text-[11px] font-bold transition-colors py-1 pr-2.5'
const PRESSED = 'bg-emerald text-paper'
const IDLE = 'bg-paper-deep text-ink-soft hover:bg-paper-edge'

// An avatar is a round picture that sits nearer the edge than an emoji does.
function leadingClasses(icon: ReactNode, avatar: ReactNode): string {
  if (avatar) return 'gap-1.5 pl-1'
  if (icon) return 'gap-1 pl-2.5'
  return 'pl-2.5'
}

// role="switch" is for a chip that is a single on/off setting rather than
// one of a set; it announces checked instead of pressed.
export type ToggleChipProps = {
  pressed: boolean
  onClick: () => void
  icon?: ReactNode
  avatar?: ReactNode
  role?: 'switch'
  children: ReactNode
}

export default function ToggleChip({ pressed, onClick, icon, avatar, role, children }: ToggleChipProps) {
  const stateProps = role === 'switch' ? { role, 'aria-checked': pressed } : { 'aria-pressed': pressed }

  return (
    <Action
      variant="unstyled"
      type="button"
      onClick={onClick}
      darkFill={pressed ? 'emerald' : undefined}
      className={`${BASE} ${leadingClasses(icon, avatar)} ${pressed ? PRESSED : IDLE}`}
      {...stateProps}
    >
      {avatar}
      {icon && <span aria-hidden="true">{icon}</span>}
      {children}
    </Action>
  )
}
