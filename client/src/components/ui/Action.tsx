import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { Link, type LinkProps, type To } from 'react-router-dom'
import Spinner from './Spinner'

// One pill for every action, and colour is the only thing that changes.
const PILL =
  'inline-flex items-center justify-center rounded-full font-extrabold whitespace-nowrap transition-[color,background-color,box-shadow]'
const CAN_LIFT = 'hover:not-disabled:not-aria-disabled'

const SIZES = {
  md: 'gap-2 h-9 px-4 text-[13px]',
  sm: 'gap-1.5 h-7 px-3.5 text-xs',
} as const

export type ActionSize = keyof typeof SIZES

// Pick by what the button does:
//   paper         the default
//   primary       the one main action on a screen or dialog
//   paper-danger  leaves, clears or opens a delete; can still be undone or refused
//   danger        confirms a permanent delete
//   quiet         text alone, beside other content
const VARIANT_CLASSES = {
  paper: 'text-ink action-paper',
  'paper-danger': 'text-coral-deep action-paper',
  primary: `text-white bg-[image:var(--gradient-brand)] ${CAN_LIFT}:shadow-[var(--shadow-cta)]`,
  danger: `text-white bg-coral-deep ${CAN_LIFT}:shadow-[var(--shadow-cta-danger)]`,
  quiet: `text-emerald ${CAN_LIFT}:bg-mint`,
  link: '',
  unstyled: '',
} as const

export type ActionVariant = keyof typeof VARIANT_CLASSES

// A link's colour and underline are its own two choices; size and weight
// come from the caller, since links sit inside text of every size. inherit
// keeps the surrounding text's colour until hovered.
const LINK_SCHEMES = {
  emerald: 'text-emerald',
  inherit: 'hover:text-emerald',
  muted: 'text-ink-softer hover:text-coral-deep transition-colors',
} as const

export type ActionLinkScheme = keyof typeof LINK_SCHEMES

const LINK_UNDERLINES = {
  hover: 'hover:underline',
  always: 'underline',
  dotted: 'underline decoration-dotted',
} as const

export type ActionLinkUnderline = keyof typeof LINK_UNDERLINES

// Keyboard focus is a solid 2px ring drawn inside the edge, so an
// overflow-hidden parent can't clip it. WCAG 1.4.11 wants 3:1 against what
// it sits on, which is the control's own fill:
//   emerald  on paper, mint and the light tints (4.2:1 or better)
//   paper    on the dark fills (4.4:1 or better), set 2px in behind a band of
//            the fill colour: a paper ring at the very edge would merge with
//            the paper page and just make the button look smaller.
//   on-coral on coral (7.6:1), at the edge: paper on coral is only 2.7:1.
const FOCUS_VISIBLE = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset'
const FOCUS_ON_LIGHT = 'focus-visible:ring-emerald'
const FOCUS_ON_DARK = 'focus-visible:ring-paper focus-visible:ring-offset-2'
const FOCUS_ON_DARK_FILL = {
  emerald: `${FOCUS_ON_DARK} focus-visible:ring-offset-emerald`,
  coral: 'focus-visible:ring-on-coral',
  'coral-deep': `${FOCUS_ON_DARK} focus-visible:ring-offset-coral-deep`,
} as const

export type ActionDarkFill = keyof typeof FOCUS_ON_DARK_FILL

const FOCUS_BY_VARIANT: Partial<Record<ActionVariant, string>> = {
  primary: FOCUS_ON_DARK_FILL.emerald,
  danger: FOCUS_ON_DARK_FILL['coral-deep'],
}

const BUTTON_RESET = 'cursor-pointer'
const LINK_RESET = 'no-underline'

type ComposeOptions = {
  variant: ActionVariant
  size: ActionSize
  scheme: ActionLinkScheme
  underline: ActionLinkUnderline
  darkFill?: ActionDarkFill
  elementReset: string
  className: string
}

function lookClasses({
  variant,
  size,
  scheme,
  underline,
}: Omit<ComposeOptions, 'darkFill' | 'elementReset' | 'className'>) {
  if (variant === 'unstyled') return ''
  if (variant === 'link') return `${LINK_SCHEMES[scheme]} ${LINK_UNDERLINES[underline]}`

  return `${PILL} ${SIZES[size]} ${VARIANT_CLASSES[variant]}`
}

function compose({ variant, size, scheme, underline, darkFill, elementReset, className }: ComposeOptions): string {
  const variantClasses = lookClasses({ variant, size, scheme, underline })
  const focusColour = darkFill ? FOCUS_ON_DARK_FILL[darkFill] : (FOCUS_BY_VARIANT[variant] ?? FOCUS_ON_LIGHT)
  return [variantClasses, elementReset, FOCUS_VISIBLE, focusColour, className].filter(Boolean).join(' ')
}

// Field notes:
//   size                read by every variant but link and unstyled
//   scheme / underline  only read by variant="link"
//   darkFill            the fill an unstyled button paints itself, so its
//                       focus ring is one that reads on it (FOCUS_ON_DARK_FILL)
type ActionBaseProps = {
  variant?: ActionVariant
  size?: ActionSize
  scheme?: ActionLinkScheme
  underline?: ActionLinkUnderline
  darkFill?: ActionDarkFill
  disabled?: boolean
  className?: string
  children?: ReactNode
  'aria-label'?: string
}

type ActionLinkProps = ActionBaseProps &
  Omit<LinkProps, 'to' | 'className' | 'children'> & {
    ref?: Ref<HTMLAnchorElement>
    busy?: never
    to: To
    href?: never
    external?: never
  }

type ActionAnchorProps = ActionBaseProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'className' | 'children'> & {
    ref?: Ref<HTMLAnchorElement>
    busy?: never
    href: string
    to?: never
    external?: boolean
  }

// busy: what the button started is still on its way. It keeps its size and its
// focus, and a press does nothing.
type ActionButtonProps = ActionBaseProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> & {
    ref?: Ref<HTMLButtonElement>
    busy?: boolean
    to?: never
    href?: never
    external?: never
  }

export type ActionProps = ActionLinkProps | ActionAnchorProps | ActionButtonProps

// `to`/`href` aren't literal discriminants (both are plain `string`-ish on
// their owning member), so TS can't prove a falsy check eliminates that
// member on its own — it would keep carrying all three members' `ref` /
// `onClick` / `type` types into the button branch below. These predicates
// assert the same truthy check the original code branched on, so the
// narrowing actually sticks.
function hasTo(props: ActionProps): props is ActionLinkProps {
  return Boolean(props.to)
}

function hasHref(props: ActionProps): props is ActionAnchorProps {
  return Boolean(props.href)
}

export default function Action(props: ActionProps) {
  if (hasTo(props)) {
    // onClick forwards to the rendered <Link> so it fires before navigation.
    // Disabled renders a real disabled <button> instead — onClick is pulled
    // out of props before the spread, so it never reaches that branch.
    // `type` is still a no-op on the enabled path (anchor `type` is a
    // MIME-type hint, unused); `external` only applies to the `href` branch
    // below.
    const {
      ref,
      to,
      variant = 'paper',
      size = 'md',
      scheme = 'emerald',
      underline = 'hover',
      darkFill,
      className = '',
      disabled = false,
      children,
      'aria-label': ariaLabel,
      onClick,
      type: _type,
      external: _external,
      ...kwargs
    } = props
    const classes = compose({ variant, size, scheme, underline, darkFill, elementReset: LINK_RESET, className })
    if (disabled) {
      // A bare <span role="link"> can't clear Biome's useSemanticElements
      // rule (it wants a real <a>) without an <a> that then needs a real
      // href — which would make it navigable again. A native disabled
      // <button> sidesteps that: real disabled semantics every AT already
      // understands, automatically out of tab order, and unclickable at
      // the DOM level (no onClick to strip, unlike the enabled branch).
      // kwargs is typed against HTMLAnchorElement (this branch's `ref` /
      // event-handler generics come from LinkProps); the cast only affects
      // TS's element-generic bookkeeping — the DOM attributes it carries
      // (aria-*, data-*, id, style…) are element-agnostic.
      return (
        <button
          type="button"
          disabled
          aria-disabled="true"
          aria-label={ariaLabel}
          className={classes}
          {...(kwargs as ButtonHTMLAttributes<HTMLButtonElement>)}
        >
          {children}
        </button>
      )
    }
    return (
      <Link ref={ref} to={to} className={classes} aria-label={ariaLabel} onClick={onClick} {...kwargs}>
        {children}
      </Link>
    )
  }

  if (hasHref(props)) {
    // See the `to` branch above — onClick forwards the same way, and stays
    // off the disabled <button>.
    const {
      ref,
      href,
      external = false,
      variant = 'paper',
      size = 'md',
      scheme = 'emerald',
      underline = 'hover',
      darkFill,
      className = '',
      disabled = false,
      children,
      'aria-label': ariaLabel,
      onClick,
      type: _type,
      ...kwargs
    } = props
    const classes = compose({ variant, size, scheme, underline, darkFill, elementReset: LINK_RESET, className })
    const targetProps = external ? { target: '_blank', rel: 'noopener noreferrer' } : {}
    if (disabled) {
      // See the `to` branch above for why this is a real disabled <button>
      // rather than a <span role="link">, and for the kwargs cast.
      return (
        <button
          type="button"
          disabled
          aria-disabled="true"
          aria-label={ariaLabel}
          className={classes}
          {...(kwargs as ButtonHTMLAttributes<HTMLButtonElement>)}
        >
          {children}
        </button>
      )
    }
    return (
      <a
        ref={ref}
        href={href}
        className={classes}
        aria-label={ariaLabel}
        onClick={onClick}
        {...targetProps}
        {...kwargs}
      >
        {children}
      </a>
    )
  }

  const {
    ref,
    onClick,
    type,
    variant = 'paper',
    size = 'md',
    scheme = 'emerald',
    underline = 'hover',
    darkFill,
    className = '',
    disabled = false,
    busy,
    'aria-disabled': ariaDisabled,
    children,
    'aria-label': ariaLabel,
    external: _external,
    ...kwargs
  } = props

  // Unstyled and link skip the default disabled dim — consumers style their
  // own disabled state.
  const baseButtonClasses = compose({
    variant,
    size,
    scheme,
    underline,
    darkFill,
    elementReset: BUTTON_RESET,
    className,
  })
  const classes =
    variant === 'unstyled' || variant === 'link'
      ? baseButtonClasses
      : `${baseButtonClasses} disabled:opacity-60 disabled:cursor-not-allowed`

  return (
    <button
      ref={ref}
      type={type ?? 'button'}
      onClick={busy ? (event) => event.preventDefault() : onClick}
      disabled={disabled}
      aria-disabled={busy || ariaDisabled}
      aria-busy={busy}
      className={busy ? `relative ${classes}` : classes}
      aria-label={ariaLabel}
      {...kwargs}
    >
      {busy ? <BusyWords>{children}</BusyWords> : children}
    </button>
  )
}

// See-through rather than hidden: hidden words would take the button's name away.
function BusyWords({ children }: { children: ReactNode }) {
  return (
    <>
      <span className="opacity-0">{children}</span>
      <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
        <Spinner size="sm" scheme="current" />
      </span>
    </>
  )
}
