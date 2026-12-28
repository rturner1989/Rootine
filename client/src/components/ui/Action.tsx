import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { Link, type LinkProps, type To } from 'react-router-dom'

// rounded-md (12px) is the app-wide default radius; pills stay rounded-full.
const BASE_BUTTON = 'inline-flex items-center justify-center rounded-md transition'
const SIZE_MD = 'gap-2 px-6 py-3 text-sm font-extrabold active:scale-[0.98]'

// ghost-danger is reversible-but-red (log out, not delete); solid `danger`
// stays reserved for irreversible actions, so the two never compete on the
// same surface.
const VARIANT_CLASSES = {
  primary: `${BASE_BUTTON} ${SIZE_MD} text-white bg-[image:var(--gradient-brand)] shadow-[var(--shadow-cta)]`,
  secondary: `${BASE_BUTTON} ${SIZE_MD} bg-mint text-emerald`,
  danger: `${BASE_BUTTON} ${SIZE_MD} text-white bg-coral-deep shadow-[var(--shadow-cta-danger)]`,
  'ghost-danger': `${BASE_BUTTON} ${SIZE_MD} bg-coral/10 text-coral-deep hover:bg-coral/15`,
  'cta-card':
    'block w-full p-4 rounded-lg text-white text-left bg-[image:var(--gradient-forest)] transition-transform active:scale-[0.99]',
  flat: 'inline-flex items-center gap-2 h-9 px-4 rounded-full text-[13px] font-extrabold text-ink action-flat transition-shadow',
  'flat-primary':
    'inline-flex items-center justify-center h-9 px-4 rounded-full text-sm font-extrabold text-white bg-[image:var(--gradient-brand)] hover:shadow-[var(--shadow-cta)] transition-shadow',
  quiet:
    'inline-flex items-center gap-1.5 px-3 py-[7px] rounded-full text-[13px] font-extrabold text-emerald hover:bg-mint transition-colors',
  ghost: 'inline-flex items-center gap-1 text-ink-soft font-semibold hover:text-ink transition-colors',
  link: '',
  unstyled: '',
} as const

export type ActionVariant = keyof typeof VARIANT_CLASSES

// A link's colour and underline are its own two choices; size and weight
// come from the caller, since links sit inside text of every size. inherit
// keeps the surrounding text's colour until hovered.
const LINK_SCHEMES = {
  emerald: 'text-emerald',
  coral: 'text-coral-deep',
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
  forest: `${FOCUS_ON_DARK} focus-visible:ring-offset-forest`,
} as const

export type ActionDarkFill = keyof typeof FOCUS_ON_DARK_FILL

const FOCUS_BY_VARIANT: Partial<Record<ActionVariant, string>> = {
  primary: FOCUS_ON_DARK_FILL.emerald,
  'flat-primary': FOCUS_ON_DARK_FILL.emerald,
  danger: FOCUS_ON_DARK_FILL['coral-deep'],
  'cta-card': FOCUS_ON_DARK_FILL.forest,
}

const BUTTON_RESET = 'cursor-pointer'
const LINK_RESET = 'no-underline'

type ComposeOptions = {
  variant: ActionVariant
  scheme: ActionLinkScheme
  underline: ActionLinkUnderline
  darkFill?: ActionDarkFill
  elementReset: string
  className: string
}

function compose({ variant, scheme, underline, darkFill, elementReset, className }: ComposeOptions): string {
  const variantClasses =
    variant === 'link' ? `${LINK_SCHEMES[scheme]} ${LINK_UNDERLINES[underline]}` : VARIANT_CLASSES[variant]
  const focusColour = darkFill ? FOCUS_ON_DARK_FILL[darkFill] : (FOCUS_BY_VARIANT[variant] ?? FOCUS_ON_LIGHT)
  return [variantClasses, elementReset, FOCUS_VISIBLE, focusColour, className].filter(Boolean).join(' ')
}

// Field notes:
//   scheme / underline  only read by variant="link"
//   darkFill            the fill an unstyled button paints itself, so its
//                       focus ring is one that reads on it (FOCUS_ON_DARK_FILL)
type ActionBaseProps = {
  variant?: ActionVariant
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
    to: To
    href?: never
    external?: never
  }

type ActionAnchorProps = ActionBaseProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'className' | 'children'> & {
    ref?: Ref<HTMLAnchorElement>
    href: string
    to?: never
    external?: boolean
  }

type ActionButtonProps = ActionBaseProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> & {
    ref?: Ref<HTMLButtonElement>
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
      variant = 'primary',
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
    const classes = compose({ variant, scheme, underline, darkFill, elementReset: LINK_RESET, className })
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
      variant = 'primary',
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
    const classes = compose({ variant, scheme, underline, darkFill, elementReset: LINK_RESET, className })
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
    variant = 'primary',
    scheme = 'emerald',
    underline = 'hover',
    darkFill,
    className = '',
    disabled = false,
    children,
    'aria-label': ariaLabel,
    external: _external,
    ...kwargs
  } = props

  // Unstyled and link skip the default disabled dim — consumers style their
  // own disabled state.
  const baseButtonClasses = compose({ variant, scheme, underline, darkFill, elementReset: BUTTON_RESET, className })
  const classes =
    variant === 'unstyled' || variant === 'link'
      ? baseButtonClasses
      : `${baseButtonClasses} disabled:opacity-60 disabled:cursor-not-allowed`

  return (
    <button
      ref={ref}
      type={type ?? 'button'}
      onClick={onClick}
      disabled={disabled}
      className={classes}
      aria-label={ariaLabel}
      {...kwargs}
    >
      {children}
    </button>
  )
}
