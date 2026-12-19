import type { ButtonHTMLAttributes } from 'react'
import Action from './Action'

// The focus ring goes outside the track, on a wrapper, as SegmentedControl's
// does: Action's inset emerald ring is 2.4:1 on the leaf "on" fill, under
// WCAG 1.4.11's 3:1, so the track overrides it: no ring when on, and the
// off state's own outline kept while focused. The paper offset keeps the
// emerald ring 5.1:1 whatever the track's colour.
const WRAPPER =
  'inline-flex shrink-0 rounded-full has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-paper'
const TRACK =
  'relative shrink-0 w-[42px] h-[24px] rounded-full transition-colors duration-quick disabled:opacity-60 disabled:cursor-not-allowed'
const TRACK_ON = 'bg-leaf focus-visible:!ring-0'
// paper-edge alone sits at 1.3:1 against the paper card behind it, so
// the off state needs its own outline to stay a visible control at all
// (WCAG 1.4.11). The mockup omits this.
const TRACK_OFF = 'bg-paper-edge ring-1 ring-ink-softer focus-visible:!ring-1 focus-visible:!ring-ink-softer'

const KNOB =
  'absolute top-[3px] left-[3px] w-[18px] h-[18px] rounded-full bg-paper shadow-warm-sm transition-transform duration-quick motion-reduce:transition-none'
const KNOB_ON = 'translate-x-[18px]'

export type ToggleProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onChange' | 'disabled' | 'className' | 'children'
> & {
  checked?: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
  className?: string
}

// Binary on/off switch. `role="switch"` rather than a checkbox: the
// change applies immediately, there's no form to submit. Needs a `label`
// — knob position is the only other signal, so without one a screen
// reader announces "switch, on" and nothing else.
export default function Toggle({
  checked = false,
  onChange,
  label,
  disabled = false,
  className = '',
  ...kwargs
}: ToggleProps) {
  return (
    <span className={`${WRAPPER} ${className}`}>
      <Action
        variant="unstyled"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`${TRACK} ${checked ? TRACK_ON : TRACK_OFF}`}
        {...kwargs}
      >
        <span aria-hidden="true" className={`${KNOB} ${checked ? KNOB_ON : ''}`} />
      </Action>
    </span>
  )
}
