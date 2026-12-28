import type { ReactNode } from 'react'
import IconDisc from './IconDisc'

// sm is a settings line (Me), md a care panel line (the plant page). Each
// keeps the divider colour and end padding its card was drawn with.
const SIZES = {
  sm: {
    row: 'py-3 border-t border-paper-edge first:border-t-0 first:pt-1.5',
    disc: 'sm',
    tint: 'bg-mint text-emerald',
    title: 'text-[13px] font-bold text-ink',
    description: 'text-[11px] font-semibold text-ink-soft leading-snug mt-0.5',
  },
  md: {
    row: 'py-3 first:pt-0 last:pb-0 border-b border-mint last:border-b-0',
    disc: 'lg',
    tint: 'bg-paper-deep text-ink-soft',
    title: 'text-sm font-bold text-ink leading-tight',
    description: 'text-xs text-ink-soft leading-snug mt-0.5',
  },
} as const

export type ListRowSize = keyof typeof SIZES

// descriptionId lets the trailing control point at the description with
// aria-describedby; otherwise tabbing straight to a switch announces the title
// alone and skips the sentence explaining what it does.
export type ListRowProps = {
  icon: ReactNode
  tint?: string
  title: ReactNode
  description?: ReactNode
  descriptionId?: string
  trailing?: ReactNode
  size?: ListRowSize
}

// Rows divide from each other rather than carrying their own chrome, so a card
// of them reads as one list.
export default function ListRow({
  icon,
  tint,
  title,
  description,
  descriptionId,
  trailing,
  size = 'md',
}: ListRowProps) {
  const sizeStyles = SIZES[size]

  return (
    <div className={`flex items-center gap-3 ${sizeStyles.row}`}>
      <IconDisc size={sizeStyles.disc} tint={tint ?? sizeStyles.tint}>
        {icon}
      </IconDisc>
      <span className="flex-1 min-w-0">
        <span className={`block ${sizeStyles.title}`}>{title}</span>
        {description && (
          <span id={descriptionId} className={`block ${sizeStyles.description}`}>
            {description}
          </span>
        )}
      </span>
      {trailing}
    </div>
  )
}
