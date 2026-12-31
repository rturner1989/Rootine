import type { ReactNode } from 'react'
import Action from './Action'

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
    <Action size="sm" onClick={onClick} {...stateProps}>
      {/* A round picture sits nearer the edge than an emoji does. */}
      {avatar && <span className="-ml-2.5 shrink-0">{avatar}</span>}
      {icon && <span aria-hidden="true">{icon}</span>}
      {children}
    </Action>
  )
}
