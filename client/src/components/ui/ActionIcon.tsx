import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import Action, { type ActionProps } from './Action'
import Tooltip, { type TooltipPlacement } from './Tooltip'

// Each scheme names its own glyph colour, because two text colours in one
// class string resolve by stylesheet order, not by which came last.
//   paper     the default: Action's paper pill, as a circle
//   overlay   opaque in both states, for controls on top of a photo: a
//             translucent hover reads as smudged over imagery
//   clear     no fill until hovered, for a control inside another control
//   floating  a raised, near-opaque disc over a dimmed backdrop
const SCHEMES = {
  paper: 'text-ink action-paper',
  overlay: 'text-ink-soft bg-paper hover:bg-paper-deep',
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

const AT_LIMIT = { 'aria-disabled': true, onClick: undefined }

// `variant` and `aria-label` are ActionIcon-internal — it always renders
// `variant="unstyled"` and derives its accessible name from `label`, so
// they're dropped from the public type. `Omit` on a union type would
// collapse it to the members' shared keys, losing the to/href/button
// branch shapes Action's union exists to keep separate — this distributes
// the omission over each member instead.
type DistributiveOmit<Props, Key extends keyof ActionProps> = Props extends ActionProps ? Omit<Props, Key> : never

// Field notes:
//   glyph      draws the glyph at another size's scale, for a small mark in
//              a roomier hit area
//   tooltip    false for none, a string when the tip should be shorter than
//              the accessible name ("Remove" for "Remove Kitchen")
//   badge      a small mark over the glyph, like an unread count; give it
//              aria-hidden and say the same in the label
//   isAtLimit  nothing more this way: it says it is unavailable, looks it and
//              does nothing, but stays focusable, so focus never drops from
//              under the person
export type ActionIconProps = DistributiveOmit<
  ActionProps,
  'variant' | 'size' | 'aria-label' | 'scheme' | 'underline'
> & {
  icon: IconProp
  label: string
  scheme?: ActionIconScheme
  size?: ActionIconSize
  glyph?: ActionIconSize
  tooltipPlacement?: TooltipPlacement
  tooltip?: boolean | string
  badge?: ReactNode
  isAtLimit?: boolean
}

export default function ActionIcon(props: ActionIconProps) {
  const {
    icon,
    label,
    scheme = 'paper',
    size = 'sm',
    glyph = size,
    tooltipPlacement = 'top',
    tooltip = true,
    badge,
    isAtLimit = false,
    className = '',
    ...kwargs
  } = props
  const schemeClasses = SCHEMES[scheme] ?? SCHEMES.paper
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
      {...(isAtLimit && AT_LIMIT)}
      aria-label={label}
      className={`relative group ${sizeRecipe.wrapper} rounded-full ${schemeClasses} transition-[color,background-color,box-shadow] flex items-center justify-center cursor-pointer aria-disabled:cursor-not-allowed aria-disabled:[&>svg]:opacity-50 ${className}`}
    >
      <FontAwesomeIcon icon={icon} className={glyphClasses} />
      {badge}
      {tooltip !== false && <Tooltip placement={tooltipPlacement}>{tooltipText}</Tooltip>}
    </Action>
  )
}
