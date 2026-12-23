import type { ElementType, ReactNode } from 'react'

const VARIANTS = {
  card: {
    wrapper:
      'inline-flex items-center gap-1.5 text-[10px] font-extrabold tracking-[0.22em] uppercase text-emerald mb-2',
    dot: 'w-[7px] h-[7px] rounded-full bg-emerald shadow-[0_0_0_3px_rgba(17,123,40,0.2)]',
  },
  pill: {
    wrapper:
      'inline-flex w-fit items-center gap-2 px-3 py-1 rounded-full bg-paper/15 text-[10px] font-extrabold tracking-[0.18em] uppercase text-paper/85',
    dot: 'w-[7px] h-[7px] rounded-full bg-sunshine',
  },
} as const

export type PreheadingVariant = keyof typeof VARIANTS

export type PreheadingProps = {
  variant?: PreheadingVariant
  as?: ElementType
  className?: string
  children?: ReactNode
}

export default function Preheading({ variant = 'card', as: Tag = 'div', className = '', children }: PreheadingProps) {
  const variantStyles = VARIANTS[variant] ?? VARIANTS.card
  return (
    <Tag className={`[overflow-wrap:anywhere] ${variantStyles.wrapper} ${className}`}>
      <span aria-hidden="true" className={`shrink-0 ${variantStyles.dot}`} />
      {children}
    </Tag>
  )
}
