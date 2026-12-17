import type { ReactNode } from 'react'

const VARIANTS = {
  block: 'rounded-md',
  round: 'rounded-full',
  line: 'h-3 rounded-full',
} as const

export type SkeletonVariant = keyof typeof VARIANTS

export type SkeletonProps = {
  variant?: SkeletonVariant
  className?: string
}

function Skeleton({ variant = 'block', className = '' }: SkeletonProps) {
  return <div aria-hidden="true" className={`skeleton-shimmer ${VARIANTS[variant]} ${className}`} />
}

export type SkeletonTextProps = {
  lines?: number
  className?: string
}

function Text({ lines = 2, className = '' }: SkeletonTextProps) {
  const lineNumbers = Array.from({ length: lines }, (_, index) => index + 1)
  return (
    <div aria-hidden="true" className={`flex flex-col gap-2 ${className}`}>
      {lineNumbers.map((lineNumber) => (
        <Skeleton key={lineNumber} variant="line" className={lineNumber === lines && lines > 1 ? 'w-2/3' : 'w-full'} />
      ))}
    </div>
  )
}

export type SkeletonCardProps = {
  className?: string
  children?: ReactNode
}

// Mirrors Card's rounded column frame, minus the warm shadow — a lifted
// placeholder reads as content that's already arrived.
function SkeletonCard({ className = '', children }: SkeletonCardProps) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-md flex flex-col bg-paper ring-1 ring-inset ring-paper-edge ${className}`}
    >
      {children}
    </div>
  )
}

export type SkeletonRegionProps = {
  label: string
  className?: string
  children?: ReactNode
}

// The shapes are aria-hidden, so the status is the only thing assistive tech
// hears. It sits beside the busy region rather than inside it: some screen
// readers hold back live-region output from inside an aria-busy subtree.
function Region({ label, className = '', children }: SkeletonRegionProps) {
  return (
    <>
      <span role="status" className="sr-only">
        {label}
      </span>
      <div aria-busy="true" className={`skeleton-reveal ${className}`}>
        {children}
      </div>
    </>
  )
}

export default Object.assign(Skeleton, { Text, Card: SkeletonCard, Region })
