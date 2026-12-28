import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import Action, { type ActionProps } from './Action'
import Tooltip, { type TooltipPlacement } from './Tooltip'

// Each scheme names its own glyph colour, because two text colours in one
// class string resolve by stylesheet order, not by which came last.
//   overlay   opaque in both states, for controls on top of a photo: a
//             translucent hover reads as smudged over imagery
//   clear     no fill until hovered, for a control inside another control
//   floating  a raised, near-opaque disc over a dimmed backdrop
const SCHEMES = {
  neutral: 'text-ink-soft bg-ink/[0.04] hover:bg-ink/[0.08] hover:text-ink',
  paper: 'text-ink-soft bg-paper-deep hover:bg-mint/60 hover:text-ink',
  overlay: 'text-ink-soft bg-paper hover:bg-paper-deep',
  ink: 'text-ink-soft bg-ink/[0.08] hover:bg-ink/[0.12] hover:text-ink',
  clear: 'text-ink-soft hover:bg-ink/10',
  floating: 'text-ink bg-paper/90 ring-1 ring-ink/10 shadow-warm-sm hover:bg-paper',
} as const

export type ActionIconScheme = keyof typeof SCHEMES

// xs draws at 20px but its hit area reaches 24px, the WCAG 2.5.8 minimum.
const SIZES = {
  xs: { wrapper: "w-5 h-5 before:absolute before:-inset-0.5 before:content-['']", icon: 'w-2.5 h-2.5' },
  sm: { wrapper: 'w-7 h-7', icon: 'w-3 h-3' },
  md: { wrapper: 'w-9 h-9', icon: 'w-4 h-4' },
  lg: { wrapper: 'w-10 h-10', icon: 'w-4 h-4' },
} as const

export type ActionIconSize = keyof typeof SIZES

// `variant` and `aria-label` are ActionIcon-internal — it always renders
// `variant="unstyled"` and derives its accessible name from `label`, so
// they're dropped from the public type. `Omit` on a union type would
// collapse it to the members' shared keys, losing the to/href/button
// branch shapes Action's union exists to keep separate — this distributes
// the omission over each member instead.
type DistributiveOmit<Props, Key extends keyof ActionProps> = Props extends ActionProps ? Omit<Props, Key> : never

// Field notes:
//   glyph    draws the glyph at another size's scale, for a small mark in
//            a roomier hit area
//   tooltip  false for none, a string when the tip should be shorter than
//            the accessible name ("Remove" for "Remove Kitchen")
//   badge    a small mark over the glyph, like an unread count; give it
//            aria-hidden and say the same in the label
export type ActionIconProps = DistributiveOmit<ActionProps, 'variant' | 'aria-label' | 'scheme' | 'underline'> & {
  icon: IconProp
  label: string
  scheme?: ActionIconScheme
  size?: ActionIconSize
  glyph?: ActionIconSize
  tooltipPlacement?: TooltipPlacement
  tooltip?: boolean | string
  badge?: ReactNode
}

export default function ActionIcon(props: ActionIconProps) {
  const {
    icon,
    label,
    scheme = 'neutral',
    size = 'sm',
    glyph = size,
    tooltipPlacement = 'top',
    tooltip = true,
    badge,
    className = '',
    ...kwargs
  } = props
  const schemeClasses = SCHEMES[scheme] ?? SCHEMES.neutral
  const sizeRecipe = SIZES[size] ?? SIZES.sm
  const glyphClasses = (SIZES[glyph] ?? sizeRecipe).icon
  const tooltipText = typeof tooltip === 'string' ? tooltip : label

  // kwargs spread before aria-label so a caller's own aria-label can't
  // clobber the canonical accessible name. ref/onClick ride through kwargs
  // rather than being named here: Action's union types them per
  // to/href/button branch, and naming them would force one (wrong) type.
  return (
    <Action
      variant="unstyled"
      {...kwargs}
      aria-label={label}
      className={`relative group ${sizeRecipe.wrapper} rounded-full ${schemeClasses} transition-colors flex items-center justify-center cursor-pointer ${className}`}
    >
      <FontAwesomeIcon icon={icon} className={glyphClasses} />
      {badge}
      {tooltip !== false && <Tooltip placement={tooltipPlacement}>{tooltipText}</Tooltip>}
    </Action>
  )
}
