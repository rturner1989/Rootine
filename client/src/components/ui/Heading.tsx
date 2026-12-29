import type { ElementType, HTMLAttributes, ReactNode, Ref } from 'react'
import Preheading, { type PreheadingVariant } from './Preheading'

// eyebrow delegates to the eyebrow-label utility so the canonical
// 10px / extrabold / 0.14em tracking stays in one place (globals.css).
const VARIANTS = {
  display: 'font-display italic font-normal text-[40px] leading-[1.15] tracking-tight',
  'display-lg': 'font-display italic font-normal text-[54px] leading-[1.02] tracking-tight',
  'display-xl': 'font-display italic font-light text-[64px] leading-[1.15] tracking-tight',
  panel: 'font-display italic font-semibold text-[22px] leading-none tracking-[-0.02em]',
  section: 'font-display italic font-semibold text-[18px] leading-none tracking-[-0.02em]',
  card: 'font-display italic font-normal text-base leading-tight tracking-[-0.01em]',
  compact: 'font-sans font-extrabold text-base text-ink leading-tight',
  eyebrow: 'eyebrow-label',
} as const

// For a heading code moves focus to (`tabIndex={-1}`), so a keyboard user sees
// where they have landed.
const FOCUS_RING =
  'rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald'

// Headings hold names people typed, which may have no space to break at.
const WRAP = '[overflow-wrap:anywhere]'

export type HeadingVariant = keyof typeof VARIANTS

const PREHEADING_VARIANT_BY_HEADING: Record<HeadingVariant, PreheadingVariant> = {
  display: 'card',
  'display-lg': 'pill',
  'display-xl': 'card',
  panel: 'card',
  section: 'card',
  card: 'card',
  compact: 'card',
  eyebrow: 'card',
}

export type HeadingProps = HTMLAttributes<HTMLElement> & {
  ref?: Ref<HTMLHeadingElement>
  as?: ElementType
  variant?: HeadingVariant
  className?: string
  preheading?: ReactNode
  subtitle?: ReactNode
  children?: ReactNode
}

export default function Heading({
  as: Tag = 'h1',
  variant = 'display',
  className = '',
  preheading,
  subtitle,
  children,
  ...kwargs
}: HeadingProps) {
  const focusClasses = kwargs.tabIndex === undefined ? '' : FOCUS_RING
  const variantClasses = `${VARIANTS[variant] ?? VARIANTS.display} ${WRAP} ${focusClasses}`

  if (!preheading && !subtitle) {
    return (
      <Tag className={`${variantClasses} ${className}`} {...kwargs}>
        {children}
      </Tag>
    )
  }

  const preheadingVariant = PREHEADING_VARIANT_BY_HEADING[variant] ?? 'card'

  return (
    <div className={className}>
      {preheading && <Preheading variant={preheadingVariant}>{preheading}</Preheading>}
      <Tag className={variantClasses} {...kwargs}>
        {children}
      </Tag>
      {subtitle && <p className="mt-2 text-sm text-ink-soft leading-relaxed">{subtitle}</p>}
    </div>
  )
}
