import type { ReactNode } from 'react'
import Card from '../ui/Card'
import Heading from '../ui/Heading'

export type SideCardProps = { title: string; meta?: string; children: ReactNode }

export default function SideCard({ title, meta, children }: SideCardProps) {
  return (
    <Card variant="paper-warm" className="gap-2.5 p-4">
      <Card.Header divider={false} className="flex items-baseline justify-between gap-3">
        <Heading as="h2" variant="panel" className="!text-[18px] text-ink">
          {title}
        </Heading>
        {meta && <Card.Meta>{meta}</Card.Meta>}
      </Card.Header>
      {children}
    </Card>
  )
}
