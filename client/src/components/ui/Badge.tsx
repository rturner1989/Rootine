import { faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ElementType, HTMLAttributes, ReactNode, Ref } from 'react'
import Action from './Action'
import Tooltip from './Tooltip'

// The clear button draws at 16px (sm) or 20px (md); a ::before pads its hit
// area out to 24px, the WCAG 2.5.8 minimum, without growing the chip.
// xs is for text alone: nothing gives it an icon or a clear, so those
// entries only keep the recipe's shape.
const SIZES = {
  xs: {
    wrapper: 'text-[9px] px-1.5 py-0.5 gap-1 font-extrabold leading-none',
    wrapperWithIcon: 'text-[9px] px-1.5 py-0.5 gap-1 font-extrabold leading-none',
    wrapperWithClear: 'text-[9px] px-1.5 py-0.5 gap-1 font-extrabold leading-none',
    icon: 'w-3 h-3 rounded-full inline-flex items-center justify-center flex-shrink-0',
    clearButton: "w-3 h-3 before:absolute before:-inset-1.5 before:content-['']",
    clearIcon: 'w-2.5 h-2.5',
  },
  sm: {
    wrapper: 'text-[10px] px-2 py-0.5 gap-1 font-extrabold',
    wrapperWithIcon: 'text-[10px] pl-1 pr-2.5 py-0.5 gap-1.5 font-extrabold',
    wrapperWithClear: 'text-[10px] pl-2 pr-0.5 py-0.5 gap-1 font-extrabold',
    icon: 'w-4 h-4 rounded-full inline-flex items-center justify-center flex-shrink-0',
    clearButton: "w-4 h-4 before:absolute before:-inset-1 before:content-['']",
    clearIcon: 'w-2.5 h-2.5',
  },
  md: {
    wrapper: 'text-xs pl-2 pr-3.5 py-2 gap-2.5 font-semibold',
    wrapperWithIcon: 'text-xs pl-2 pr-3.5 py-2 gap-2.5 font-semibold',
    wrapperWithClear: 'text-xs pl-2 pr-1 py-1 gap-1.5 font-semibold',
    icon: 'w-7 h-7 rounded-full inline-flex items-center justify-center text-sm flex-shrink-0',
    clearButton: "w-5 h-5 before:absolute before:-inset-0.5 before:content-['']",
    clearIcon: 'w-2.5 h-2.5',
  },
} as const

export type BadgeSize = keyof typeof SIZES

type SchemeRecipe = {
  softBg: string
  solidBg: string
  quietText: string
  solidText: string
  iconBg: string
  iconText: string
  tagBg?: string
  tagText?: string
}

// glass is translucent paper for badges over dark backdrops (the auth
// marketing peek pills); paper is an opaque paper chip with a paper-edge rim
// and the warm lift, a small card standing over a drawing (the house's room
// labels), which is paper-coloured itself. tag falls
// back to a scheme's soft colours; emerald and coral carry a firmer tint of
// their own for it.
const SCHEMES = {
  neutral: {
    softBg: 'bg-mint',
    solidBg: 'bg-mint',
    quietText: 'text-ink',
    solidText: 'text-ink',
    iconBg: 'bg-mint',
    iconText: 'text-ink',
  },
  emerald: {
    softBg: 'bg-emerald/10',
    solidBg: 'bg-emerald',
    quietText: 'text-emerald-deep',
    solidText: 'text-card',
    iconBg: 'bg-emerald',
    iconText: 'text-card',
    tagBg: 'bg-mint',
    tagText: 'text-emerald',
  },
  sunshine: {
    softBg: 'bg-sunshine/15',
    solidBg: 'bg-sunshine',
    quietText: 'text-ink',
    solidText: 'text-ink',
    iconBg: 'bg-sunshine',
    iconText: 'text-ink',
  },
  coral: {
    softBg: 'bg-coral/10',
    solidBg: 'bg-coral',
    quietText: 'text-coral-deep',
    solidText: 'text-on-coral',
    iconBg: 'bg-coral',
    iconText: 'text-on-coral',
    tagBg: 'bg-coral/15',
    tagText: 'text-coral-deep',
  },
  'coral-deep': {
    softBg: 'bg-coral/10',
    solidBg: 'bg-coral-deep',
    quietText: 'text-coral-deep',
    solidText: 'text-paper',
    iconBg: 'bg-coral-deep',
    iconText: 'text-paper',
  },
  glass: {
    softBg: 'bg-paper/12 backdrop-blur-light',
    solidBg: 'bg-paper/15 backdrop-blur-light',
    quietText: 'text-paper/88',
    solidText: 'text-paper',
    iconBg: 'bg-paper',
    iconText: 'text-forest',
  },
  paper: {
    softBg: 'bg-paper ring-1 ring-paper-edge shadow-warm-md',
    solidBg: 'bg-paper ring-1 ring-paper-edge shadow-warm-md',
    quietText: 'text-ink-soft',
    solidText: 'text-ink',
    iconBg: 'bg-paper-deep',
    iconText: 'text-ink-soft',
  },
} satisfies Record<string, SchemeRecipe>

export type BadgeScheme = keyof typeof SCHEMES

const VARIANT_KEYS = ['solid', 'soft', 'tag'] as const
export type BadgeVariant = (typeof VARIANT_KEYS)[number]

function schemeClasses(variant: BadgeVariant, schemeRecipe: SchemeRecipe): string {
  switch (variant) {
    case 'solid':
      return `${schemeRecipe.solidBg} ${schemeRecipe.solidText}`
    case 'tag':
      return `uppercase tracking-wider ${schemeRecipe.tagBg ?? schemeRecipe.softBg} ${schemeRecipe.tagText ?? schemeRecipe.quietText}`
    default:
      return `${schemeRecipe.softBg} ${schemeRecipe.quietText}`
  }
}

export type BadgeProps = HTMLAttributes<HTMLElement> & {
  ref?: Ref<HTMLElement>
  scheme?: BadgeScheme
  variant?: BadgeVariant
  size?: BadgeSize
  icon?: ReactNode
  as?: ElementType
  onClear?: () => void
  clearLabel?: string
  children?: ReactNode
}

export default function Badge({
  ref,
  scheme = 'neutral',
  variant = 'soft',
  size = 'sm',
  icon,
  as: Tag = 'span',
  className = '',
  onClear,
  clearLabel = 'Remove',
  children,
  ...kwargs
}: BadgeProps) {
  if (children == null || children === false || children === '') return null

  const sizeRecipe = SIZES[size] ?? SIZES.sm
  const schemeRecipe: SchemeRecipe = SCHEMES[scheme] ?? SCHEMES.neutral

  let wrapperToken: string = sizeRecipe.wrapper
  if (onClear) {
    wrapperToken = sizeRecipe.wrapperWithClear
  } else if (icon) {
    wrapperToken = sizeRecipe.wrapperWithIcon
  }

  const wrapperClasses = [
    'inline-flex items-center w-fit rounded-full',
    wrapperToken,
    schemeClasses(variant, schemeRecipe),
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <Tag ref={ref} className={wrapperClasses} {...kwargs}>
      {icon && <span className={`${sizeRecipe.icon} ${schemeRecipe.iconBg} ${schemeRecipe.iconText}`}>{icon}</span>}
      {children}
      {onClear && (
        // biome-ignore lint/plugin: chip-internal clear sized by Badge's own size recipe, not ActionIcon's
        <Action
          variant="unstyled"
          onClick={onClear}
          aria-label={clearLabel}
          className={`relative group shrink-0 rounded-full hover:bg-black/10 transition-colors flex items-center justify-center ${sizeRecipe.clearButton}`}
        >
          <FontAwesomeIcon icon={faXmark} className={sizeRecipe.clearIcon} />
          <Tooltip placement="top">{clearLabel}</Tooltip>
        </Action>
      )}
    </Tag>
  )
}
