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

export type SkeletonRowsProps = {
  count?: number
  className?: string
}

function Rows({ count = 3, className = '' }: SkeletonRowsProps) {
  const rowNumbers = Array.from({ length: count }, (_, index) => index + 1)
  return (
    <div aria-hidden="true" className={`flex flex-col ${className}`}>
      {rowNumbers.map((rowNumber) => (
        <div key={rowNumber} className="flex items-center gap-3 px-3 py-3">
          <Skeleton variant="round" className="w-9 h-9 shrink-0" />
          <div className="flex-1 flex flex-col gap-1.5 min-w-0">
            <Skeleton variant="line" className="w-1/2" />
            <Skeleton variant="line" className="h-2.5 w-1/3" />
          </div>
          <Skeleton variant="line" className="h-5 w-14 shrink-0" />
        </div>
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

// What assistive tech hears while shapes stand in, on its own for a page whose
// loading and loaded states share an element that must not be replaced.
function Status({ label }: { label: string }) {
  return (
    <span role="status" className="sr-only">
      {label}
    </span>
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
      <Status label={label} />
      <div aria-busy="true" className={`skeleton-reveal ${className}`}>
        {children}
      </div>
    </>
  )
}

export default Object.assign(Skeleton, { Text, Rows, Card: SkeletonCard, Region, Status })
