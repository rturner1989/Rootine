import type { ReactNode } from 'react'
import Card from './Card'
import Heading from './Heading'

const SIZES = {
  sm: 'gap-2.5 p-4',
  md: 'gap-3 p-5',
} as const

export type SectionCardSize = keyof typeof SIZES

export type SectionCardProps = {
  title: ReactNode
  meta?: ReactNode
  size?: SectionCardSize
  children: ReactNode
}

// No body slot: children sit straight in the card and space by its gap.
export default function SectionCard({ title, meta, size = 'md', children }: SectionCardProps) {
  return (
    <Card variant="paper-warm" className={SIZES[size]}>
      <Card.Header divider={false} className="flex items-baseline justify-between gap-3 flex-wrap">
        <Heading as="h2" variant="section" className="text-ink">
          {title}
        </Heading>
        {meta}
      </Card.Header>
      {children}
    </Card>
  )
}
