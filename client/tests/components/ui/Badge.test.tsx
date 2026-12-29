import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Badge, { type BadgeScheme } from '../../../src/components/ui/Badge'

const css = readFileSync(resolve(__dirname, '../../../src/globals.css'), 'utf8')

function tokenHex(name: string): string {
  const declaration = css.match(new RegExp(`--color-${name}:\\s*([^;]+);`))
  if (!declaration) throw new Error(`no --color-${name} in globals.css`)

  const declared = declaration[1].trim()
  const alias = declared.match(/^var\(--color-([a-z-]+)\)$/)
  return alias ? tokenHex(alias[1]) : declared
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
  const [red, green, blue] = channels.map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (lighter + 0.05) / (darker + 0.05)
}

function blend(foreground: string, background: string, opacity: number): string {
  const channel = (hex: string, offset: number) => Number.parseInt(hex.slice(offset, offset + 2), 16)
  const mixed = [1, 3, 5].map((offset) =>
    Math.round(channel(foreground, offset) * opacity + channel(background, offset) * (1 - opacity)),
  )
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`
}

function colourToken(element: HTMLElement, prefix: 'bg' | 'text'): string {
  const token = [...element.classList].find(
    (className) => className.startsWith(`${prefix}-`) && !className.startsWith('text-['),
  )
  if (!token) throw new Error(`no ${prefix}- class on the badge`)

  return token.slice(prefix.length + 1)
}

// glass is left out: its fill is translucent paper, so the backdrop decides.
const OPAQUE_SCHEMES: BadgeScheme[] = ['neutral', 'emerald', 'sunshine', 'coral', 'coral-deep']

describe('Badge', () => {
  describe('rendering', () => {
    it('has a paper scheme for a badge over a drawing: opaque paper with a rim and the warm lift', () => {
      render(
        <Badge scheme="paper" variant="tag">
          Living Room
        </Badge>,
      )
      expect(screen.getByText('Living Room')).toHaveClass(
        'bg-paper',
        'ring-paper-edge',
        'shadow-warm-md',
        'text-ink-soft',
        'uppercase',
      )
    })

    it('renders a <span> containing the given children', () => {
      render(<Badge>12</Badge>)
      const badge = screen.getByText('12')
      expect(badge.tagName).toBe('SPAN')
    })

    it('applies shared base classes (pill shape, extrabold, tiny text)', () => {
      render(<Badge>Hi</Badge>)
      const badge = screen.getByText('Hi')
      expect(badge).toHaveClass('inline-flex')
      expect(badge).toHaveClass('rounded-full')
      expect(badge).toHaveClass('font-extrabold')
    })
  })

  describe('scheme and variant', () => {
    it('defaults to scheme="neutral" variant="soft" (bg-mint text-ink)', () => {
      render(<Badge>Hi</Badge>)
      const badge = screen.getByText('Hi')
      expect(badge).toHaveClass('bg-mint')
      expect(badge).toHaveClass('text-ink')
    })

    it('applies the solid coral-deep scheme (the journal overdue pill)', () => {
      render(
        <Badge scheme="coral-deep" variant="solid">
          Overdue
        </Badge>,
      )
      const badge = screen.getByText('Overdue')
      expect(badge).toHaveClass('bg-coral-deep')
      expect(badge).toHaveClass('text-paper')
    })

    it('keeps on-coral text on the solid coral fill', () => {
      render(
        <Badge scheme="coral" variant="solid">
          3 NEW
        </Badge>,
      )
      const badge = screen.getByText('3 NEW')
      expect(badge).toHaveClass('bg-coral')
      expect(badge).toHaveClass('text-on-coral')
    })

    it('draws tag in tracked capitals on the firmer care-match tints', () => {
      render(
        <>
          <Badge scheme="emerald" variant="tag">
            Match
          </Badge>
          <Badge scheme="coral" variant="tag">
            Off
          </Badge>
        </>,
      )
      const match = screen.getByText('Match')
      expect(match).toHaveClass('uppercase', 'tracking-wider', 'bg-mint', 'text-emerald')
      const off = screen.getByText('Off')
      expect(off).toHaveClass('uppercase', 'tracking-wider', 'bg-coral/15', 'text-coral-deep')
    })

    it('falls back to the soft colours for a tag on a scheme without its own tint', () => {
      render(
        <Badge scheme="sunshine" variant="tag">
          Soon
        </Badge>,
      )
      const badge = screen.getByText('Soon')
      expect(badge).toHaveClass('uppercase', 'bg-sunshine/15', 'text-ink')
    })

    it('leaves the soft emerald and coral looks as they were', () => {
      render(
        <>
          <Badge scheme="emerald">Safe</Badge>
          <Badge scheme="coral">Toxic</Badge>
        </>,
      )
      const safe = screen.getByText('Safe')
      expect(safe).toHaveClass('bg-emerald/10', 'text-emerald-deep')
      expect(safe).not.toHaveClass('uppercase')
      expect(screen.getByText('Toxic')).toHaveClass('bg-coral/10', 'text-coral-deep')
    })

    it('falls back to neutral soft for an unknown scheme/variant combo', () => {
      // 'nonsense' is deliberately outside Badge's scheme union, proving an
      // unrecognised value falls back to neutral soft.
      render(
        // @ts-expect-error
        <Badge scheme="nonsense" variant="soft">
          X
        </Badge>,
      )
      const badge = screen.getByText('X')
      expect(badge).toHaveClass('bg-mint')
      expect(badge).toHaveClass('text-ink')
    })
  })

  describe('className and kwargs', () => {
    it('merges a user-provided className alongside scheme classes', () => {
      render(<Badge className="uppercase tracking-wider">Thriving</Badge>)
      const badge = screen.getByText('Thriving')
      expect(badge).toHaveClass('uppercase')
      expect(badge).toHaveClass('tracking-wider')
      // Default scheme still applied
      expect(badge).toHaveClass('bg-mint')
    })

    it('forwards passthrough props via ...kwargs', () => {
      render(
        <Badge id="badge-1" data-testid="b1" aria-label="Two items">
          2
        </Badge>,
      )
      const badge = screen.getByTestId('b1')
      expect(badge).toHaveAttribute('id', 'badge-1')
      expect(badge).toHaveAttribute('aria-label', 'Two items')
    })
  })

  describe('self-skip on empty children', () => {
    it('renders null when children is undefined', () => {
      const { container } = render(<Badge>{undefined}</Badge>)
      expect(container).toBeEmptyDOMElement()
    })

    it('renders null when no children are passed at all', () => {
      const { container } = render(<Badge />)
      expect(container).toBeEmptyDOMElement()
    })

    it('renders null when children is null', () => {
      const { container } = render(<Badge>{null}</Badge>)
      expect(container).toBeEmptyDOMElement()
    })

    it('renders null when children is false', () => {
      const { container } = render(<Badge>{false}</Badge>)
      expect(container).toBeEmptyDOMElement()
    })

    it('renders null when children is an empty string', () => {
      const { container } = render(<Badge>{''}</Badge>)
      expect(container).toBeEmptyDOMElement()
    })

    it('still renders when children is 0 (zero is a valid count)', () => {
      render(<Badge>{0}</Badge>)
      expect(screen.getByText('0')).toBeInTheDocument()
    })
  })

  describe('size + icon', () => {
    it("draws xs at the overdue pill's size: 9px text, px-1.5 py-0.5, no leading", () => {
      render(<Badge size="xs">2 overdue</Badge>)
      const badge = screen.getByText('2 overdue')
      expect(badge).toHaveClass('text-[9px]', 'px-1.5', 'py-0.5', 'leading-none', 'font-extrabold')
    })

    it('uses the default sm wrapper padding when no icon is provided', () => {
      render(<Badge size="sm">Plain</Badge>)
      const badge = screen.getByText('Plain')
      expect(badge).toHaveClass('px-2')
      expect(badge).not.toHaveClass('pl-1')
    })

    it('switches to wrapperWithIcon padding (pl-1 pr-2.5) when icon is passed at size="sm"', () => {
      render(
        <Badge size="sm" icon={<span data-testid="icon-node">i</span>}>
          With icon
        </Badge>,
      )
      const badge = screen.getByText('With icon')
      expect(badge).toHaveClass('pl-1')
      expect(badge).toHaveClass('pr-2.5')
    })

    it('renders the icon inside an icon-disc wrapper at size="sm"', () => {
      render(
        <Badge size="sm" icon={<span data-testid="icon-node">i</span>}>
          With icon
        </Badge>,
      )
      const iconNode = screen.getByTestId('icon-node')
      const disc = iconNode.parentElement
      expect(disc).toHaveClass('w-4')
      expect(disc).toHaveClass('h-4')
      expect(disc).toHaveClass('rounded-full')
    })

    it('uses md wrapper padding regardless of icon (single md token covers both)', () => {
      render(
        <Badge size="md" icon={<span>i</span>}>
          MD
        </Badge>,
      )
      const badge = screen.getByText('MD')
      expect(badge).toHaveClass('pl-2')
      expect(badge).toHaveClass('py-2')
    })

    it('prefers wrapperWithClear over wrapperWithIcon when both onClear and icon are present', () => {
      render(
        <Badge size="sm" icon={<span>i</span>} onClear={() => {}}>
          Both
        </Badge>,
      )
      const badge = screen.getByText('Both').closest('span')
      // sm wrapperWithClear is `pl-2 pr-0.5`
      expect(badge).toHaveClass('pl-2')
      expect(badge).toHaveClass('pr-0.5')
    })
  })

  describe('contrast', () => {
    it.each(OPAQUE_SCHEMES)('keeps solid %s text at 4.5:1 or better on its fill', (scheme) => {
      render(
        <Badge scheme={scheme} variant="solid">
          Label
        </Badge>,
      )
      const badge = screen.getByText('Label')
      const ratio = contrast(tokenHex(colourToken(badge, 'text')), tokenHex(colourToken(badge, 'bg')))
      expect(ratio).toBeGreaterThanOrEqual(4.5)
    })

    it.each(['emerald', 'coral'] as const)('keeps tag %s text at 4.5:1 or better on its tint over paper', (scheme) => {
      render(
        <Badge scheme={scheme} variant="tag">
          Label
        </Badge>,
      )
      const badge = screen.getByText('Label')
      const [fillName, opacity] = colourToken(badge, 'bg').split('/')
      const fill = opacity ? blend(tokenHex(fillName), tokenHex('paper'), Number(opacity) / 100) : tokenHex(fillName)
      expect(contrast(tokenHex(colourToken(badge, 'text')), fill)).toBeGreaterThanOrEqual(4.5)
    })
  })
})
