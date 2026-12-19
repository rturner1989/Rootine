// Canonical care-dot vocabulary — colour by kind, shape by variant.
// Logged = filled (done), scheduled = hollow ring (planned), overdue =
// coral + pulse (missed; its own colour, not the kind's). The single
// source of care colours across every calendar-ish surface: journal
// month grid + toolbar legend AND Today's week strip (which reads the
// DOT_FILL colours for its per-day task-count dots).
import type { CalendarDot, DotKind } from './calendarGrid'

export const DOT_FILL: Record<DotKind, string> = {
  water: 'bg-water',
  feed: 'bg-leaf',
  photo: 'bg-coral',
  milestone: 'bg-sunshine',
}
// The fills are 1.6–2.7:1 on the calendar grounds, under WCAG 1.4.11's 3:1,
// and on the month grid and Today's week strip the dot is the only thing that
// shows which kind of care it was. So a dot that stands alone takes a darker
// rim in its own hue (3.1:1 or better on paper, paper-deep, mint and the
// overdue tint), and a hollow scheduled dot is drawn in that rim colour. A
// legend swatch sits beside its label and needs no rim.
export const DOT_EDGE: Record<DotKind, string> = {
  water: 'border-water-edge',
  feed: 'border-leaf-deep',
  photo: 'border-coral-edge',
  milestone: 'border-sunshine-deep',
}
export const DOT_RING: Partial<Record<DotKind, string>> = { water: DOT_EDGE.water, feed: DOT_EDGE.feed }
export const DOT_LABEL: Record<DotKind, string> = {
  water: 'Water',
  feed: 'Feed',
  photo: 'Photo',
  milestone: 'Milestone',
}

export function dotClass({ kind, variant }: CalendarDot): string {
  if (variant === 'logged') return `h-2 w-2 rounded-full border ${DOT_FILL[kind]} ${DOT_EDGE[kind]}`
  if (variant === 'overdue') return 'h-2 w-2 rounded-full bg-coral-deep cal-dot-overdue'
  return `h-2 w-2 rounded-full border-[1.5px] ${DOT_RING[kind]}`
}
