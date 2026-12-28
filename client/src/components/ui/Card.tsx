import type { HTMLAttributes, ReactNode, Ref } from 'react'

// Cards stack their slots vertically by default — Card.Header /
// Card.Body / Card.Footer were always meant to flow top-to-bottom.
// Baking the flex column in saves consumers the boilerplate.
const BASE = 'rounded-md flex flex-col'

// paper-warm is the lifted warm-shadow card (page sections and the like).
// shrink-0 is baked in because these cards sit in a flex-column page main
// and must never compress below their content. Padding/gap stay on
// consumers because they vary, and it doesn't clip, so children's shadows render past the card's edge.
const VARIANTS = {
  solid: 'bg-card border border-mint overflow-hidden',
  glass: 'glass-card overflow-hidden',
  'paper-warm': 'bg-paper shadow-warm-sm shrink-0',
} as const

export type CardVariant = keyof typeof VARIANTS

export type CardProps = HTMLAttributes<HTMLDivElement> & {
  variant?: CardVariant
  ref?: Ref<HTMLDivElement>
}

function Card({ variant = 'solid', className = '', ref, children, ...kwargs }: CardProps) {
  const variantClass = VARIANTS[variant] ?? VARIANTS.solid
  return (
    <div ref={ref} className={`${BASE} ${variantClass} ${className}`} {...kwargs}>
      {children}
    </div>
  )
}

export type CardHeaderProps = HTMLAttributes<HTMLDivElement> & {
  divider?: boolean
}

function Header({ className = '', divider = true, children, ...kwargs }: CardHeaderProps) {
  const dividerClass = divider ? 'border-b border-mint' : ''
  return (
    <div className={`${dividerClass} ${className}`} {...kwargs}>
      {children}
    </div>
  )
}

// By default the body takes the card's free height and scrolls inside it (a
// dialog's long list, a drawer). scroll={false} sizes it to what it holds, for
// page sections and dialogs whose height follows their content. It still clips
// at its edges, so a child's shadow stops at the body, as dialogs have always
// drawn it.
const BODY_SCROLL = 'flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain'
const BODY_STATIC = 'flex-none overflow-hidden'

export type CardBodyProps = HTMLAttributes<HTMLDivElement> & {
  scroll?: boolean
  ref?: Ref<HTMLDivElement>
}

function Body({ scroll = true, className = '', ref, children, ...kwargs }: CardBodyProps) {
  return (
    <div ref={ref} className={`${scroll ? BODY_SCROLL : BODY_STATIC} ${className}`} {...kwargs}>
      {children}
    </div>
  )
}

export type CardFooterProps = HTMLAttributes<HTMLDivElement> & {
  divider?: boolean
}

function Footer({ className = '', divider = true, children, ...kwargs }: CardFooterProps) {
  const dividerClass = divider ? 'border-t border-mint' : ''
  return (
    <div className={`${dividerClass} ${className}`} {...kwargs}>
      {children}
    </div>
  )
}

export type CardMetaProps = {
  count?: number
  children?: ReactNode
  className?: string
}

// Header-row meta — direct port of the v2 mockup `.sl-meta`. Optional
// emerald count + uppercase tracking copy. Sits next to the heading
// inside Card.Header (or any subsection header).
function Meta({ count, children, className = '' }: CardMetaProps) {
  return (
    <span className={`text-[11px] font-bold uppercase tracking-[0.06em] text-ink-soft ${className}`}>
      {count != null ? (
        <>
          <strong className="text-emerald font-extrabold">{count}</strong>{' '}
        </>
      ) : null}
      {children}
    </span>
  )
}

export default Object.assign(Card, { Header, Body, Footer, Meta })
