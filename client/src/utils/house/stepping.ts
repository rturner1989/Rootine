// What the wheel and the arrow keys mean on the house and in its rooms (room
// level doc §6.6). No page and no clock in here: the hooks that hear them ask.

// Where the person is. Closed: a quick look, or a house still opening or loading.
export type Level = { kind: 'house' } | { kind: 'room'; index: number } | { kind: 'closed' }
export type Direction = -1 | 1
export type Move = { kind: 'open'; index: number } | { kind: 'leave' } | { kind: 'nothing' }

const NOTHING: Move = { kind: 'nothing' }

// Down goes on and up goes back: into the first room from the house, and out to
// the house from the first room.
export function moveFor(level: Level, direction: Direction, roomCount: number): Move {
  if (level.kind === 'closed') return NOTHING
  if (level.kind === 'house') return direction === 1 && roomCount > 0 ? { kind: 'open', index: 0 } : NOTHING

  const index = level.index + direction
  if (index < 0) return { kind: 'leave' }
  return index < roomCount ? { kind: 'open', index } : NOTHING
}

// One push is one step. Settled on a recording of real flicks: a trackpad goes on
// sending after the fingers lift, ever smaller, and people flick again before it
// has stopped, so a new push is told by the sizes and not by silence.
//
//   size   /\                 /\        the second climb is a new push;
//         /  \__             /  \__     the long fall after each is not
//        /      \___________/      \___
const QUIET_MS = 140
const LEAST_SIZE = 8
const AGAIN_MS = 900
const LEAST_MS_BETWEEN = 300
const SMOOTHED_OVER_MS = 60
const FALLEN_TO = 0.7
const CLIMBED_BY = 1.5
// Over 900ms a turn that isn't fading is as strong as it was a moment before.
const COMPARED_OVER_MS = 150
const STILL_TURNING = 0.85

// deltaX / deltaY: in pixels. isHeld: ⌘ or Ctrl is down, or it is a pinch.
// canScroll: a list under the pointer can still go that way.
export type WheelTurn = { at: number; deltaX: number; deltaY: number; isHeld: boolean; canScroll: boolean }
type Turned = { at: number; size: number; direction: Direction }
// peak: the largest since the step. lowest: the smallest since it fell away, or null.
type Step = { at: number; direction: Direction; peak: number; lowest: number | null }
export type Gesture = { isScroll: boolean; lastAt: number; recent: Turned[]; step: Step | null }
// swallow: nothing happens, and the page must not take it either.
export type WheelAct = 'scroll' | 'step' | 'swallow' | 'ignore'

function meanSize(turns: Turned[], from: number, to: number): number {
  const sizes = turns.filter(({ at }) => at > from && at <= to).map(({ size }) => size)
  return sizes.length === 0 ? 0 : sizes.reduce((total, size) => total + size, 0) / sizes.length
}

function isStillTurning(recent: Turned[], now: number): boolean {
  const before = meanSize(recent, now - COMPARED_OVER_MS * 2, now - COMPARED_OVER_MS)
  return before > 0 && meanSize(recent, now - COMPARED_OVER_MS, now) >= before * STILL_TURNING
}

// What the step before has seen since, this turn included.
function watch(step: Step, size: number): Step {
  const peak = Math.max(step.peak, size)
  if (step.lowest !== null) return { ...step, lowest: Math.min(step.lowest, size) }
  const hasFallen = size <= peak * FALLEN_TO
  return hasFallen ? { ...step, peak, lowest: size } : { ...step, peak }
}

function isNewPush(step: Step, latest: Turned, size: number, recent: Turned[]): boolean {
  const since = latest.at - step.at
  if (latest.size < LEAST_SIZE || since < LEAST_MS_BETWEEN) return false
  if (latest.direction !== step.direction) return true
  if (step.lowest !== null && size >= step.lowest * CLIMBED_BY && size >= step.lowest + LEAST_SIZE) return true
  return since >= AGAIN_MS && isStillTurning(recent, latest.at)
}

// What a gesture does first, scroll or step, is all it does.
export function readTurn(before: Gesture | null, turn: WheelTurn): { gesture: Gesture | null; act: WheelAct } {
  const { at, deltaX, deltaY } = turn
  if (turn.isHeld || deltaY === 0 || Math.abs(deltaX) > Math.abs(deltaY)) return { gesture: before, act: 'ignore' }

  const going = before !== null && at - before.lastAt < QUIET_MS ? before : null
  if (going ? going.isScroll : turn.canScroll)
    return { gesture: { isScroll: true, lastAt: at, recent: [], step: null }, act: 'scroll' }

  const direction = deltaY > 0 ? 1 : -1
  const latest: Turned = { at, size: Math.abs(deltaY), direction }
  const kept = going?.recent.filter((turned) => turned.at > at - COMPARED_OVER_MS * 2) ?? []
  const recent = [...kept, latest]
  const sameWay = recent.filter((turned) => turned.direction === direction)
  const size = meanSize(sameWay, at - SMOOTHED_OVER_MS, at)
  const gesture = { isScroll: false, lastAt: at, recent }

  const step = going?.step ?? null
  const isStep = step ? isNewPush(step, latest, size, recent) : latest.size >= LEAST_SIZE
  if (isStep) return { gesture: { ...gesture, step: { at, direction, peak: size, lowest: null } }, act: 'step' }

  const watched = step?.direction === direction ? watch(step, size) : step
  return { gesture: { ...gesture, step: watched }, act: 'swallow' }
}
