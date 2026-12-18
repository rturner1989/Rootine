import type { ReactNode } from 'react'

// brand (forest → emerald → leaf) is for headings on light surfaces;
// sunshine (cream → sunshine) is for dark backdrops, where the green
// gradient lacks contrast (e.g. the forest marketing column).
const VARIANTS = {
  brand: 'bg-[image:var(--gradient-display)]',
  sunshine: 'bg-[image:var(--gradient-sunshine)]',
} as const

export type EmphasisVariant = keyof typeof VARIANTS

export type EmphasisProps = {
  variant?: EmphasisVariant
  className?: string
  children?: ReactNode
}

export default function Emphasis({ variant = 'brand', className = '', children }: EmphasisProps) {
  const variantClasses = VARIANTS[variant] ?? VARIANTS.brand
  return (
    <em className={`heading-emphasis font-display italic bg-clip-text text-transparent ${variantClasses} ${className}`}>
      {children}
    </em>
  )
}
