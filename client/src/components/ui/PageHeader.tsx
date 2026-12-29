import type { ReactNode, Ref } from 'react'
import Heading, { type HeadingVariant } from './Heading'
import Preheading from './Preheading'

export type PageHeaderProps = {
  eyebrow?: ReactNode
  meta?: ReactNode
  actions?: ReactNode
  headingVariant?: HeadingVariant
  headingId?: string
  headingRef?: Ref<HTMLHeadingElement>
  className?: string
  children?: ReactNode
}

export default function PageHeader({
  eyebrow,
  meta,
  actions,
  headingVariant = 'display',
  headingId,
  headingRef,
  className = '',
  children,
}: PageHeaderProps) {
  return (
    <header className={`flex items-end justify-between gap-4 flex-wrap ${className}`}>
      <div className="flex flex-col flex-1 basis-80 min-w-0">
        {eyebrow && (
          <Preheading as="div" variant="card">
            {eyebrow}
          </Preheading>
        )}
        <Heading
          as="h1"
          variant={headingVariant}
          ref={headingRef}
          id={headingId}
          tabIndex={headingId ? -1 : undefined}
          className="text-ink"
        >
          {children}
        </Heading>
        {meta && <p className="mt-1.5 text-xs font-semibold text-ink-soft [overflow-wrap:anywhere]">{meta}</p>}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </header>
  )
}
