import { describe, expect, it } from 'vitest'
import {
  type Gesture,
  type Level,
  type Move,
  moveFor,
  readTurn,
  type WheelTurn,
} from '../../../src/utils/house/stepping'
import flicks from './flicks.json'

const inRoom = (index: number): Level => ({ kind: 'room', index })
const open = (index: number): Move => ({ kind: 'open', index })
const HOUSE: Level = { kind: 'house' }
const CLOSED: Level = { kind: 'closed' }
const NOTHING: Move = { kind: 'nothing' }

describe('moveFor, in a house of three rooms', () => {
  it.each([
    ['down on the house opens the first room', HOUSE, 1, open(0)],
    ['up on the house does nothing', HOUSE, -1, NOTHING],
    ['down in a room opens the next', inRoom(0), 1, open(1)],
    ['down in the last room does nothing', inRoom(2), 1, NOTHING],
    ['up in a room opens the one before', inRoom(2), -1, open(1)],
    ['up in the first room leaves for the house', inRoom(0), -1, { kind: 'leave' }],
    ['neither way does anything beside a quick look', CLOSED, 1, NOTHING],
    ['nor back from it', CLOSED, -1, NOTHING],
  ] as const)('%s', (_case, level, direction, move) => {
    expect(moveFor(level, direction, 3)).toEqual(move)
  })

  it('has nowhere to go in a house with no rooms', () => {
    expect(moveFor(HOUSE, 1, 0)).toEqual(NOTHING)
  })
})

// Every turn in order, and what each did.
function play(turns: (Partial<WheelTurn> & Pick<WheelTurn, 'at'>)[]) {
  let gesture: Gesture | null = null
  return turns.map((turn) => {
    const read = readTurn(gesture, { deltaX: 0, deltaY: 0, isHeld: false, canScroll: false, ...turn })
    gesture = read.gesture
    return { act: read.act, at: turn.at, deltaY: turn.deltaY ?? 0 }
  })
}

const stepsIn = (acts: ReturnType<typeof play>) => acts.filter(({ act }) => act === 'step')

const evenly = (count: number, everyMs: number, deltaY: number) =>
  Array.from({ length: count }, (_, index) => ({ at: index * everyMs, deltaY }))

// A real trackpad: gaps in ms between events, and how far each turned.
function recorded({ gaps, deltaX, deltaY }: (typeof flicks)['hard']) {
  let at = 0
  return gaps.map((gap, index) => {
    at += gap
    return { at, deltaX: deltaX[index], deltaY: deltaY[index] }
  })
}

describe('readTurn', () => {
  it.each([
    ['hard', 12],
    ['gentle', 2],
    ['held', 21],
    ['double', 2],
    ['updown', 2],
  ] as const)('reads the recorded %s flicks as %i steps', (name, count) => {
    expect(stepsIn(play(recorded(flicks[name])))).toHaveLength(count)
  })

  it('steps one way and then the other for the recorded flick there and back', () => {
    const steps = stepsIn(play(recorded(flicks.updown)))
    expect(steps.map(({ deltaY }) => Math.sign(deltaY))).toEqual([-1, 1])
  })

  it.each([
    ["a mouse's even notches", evenly(30, 100, 100)],
    ['a hand turning steadily', evenly(360, 8, 20)],
  ])('goes on stepping, about once in 900ms, for %s', (_case, turns) => {
    const steps = stepsIn(play(turns))
    expect(steps).toHaveLength(4)
    for (const [index, { at }] of steps.slice(1).entries()) expect(at - steps[index].at).toBeGreaterThanOrEqual(900)
  })

  it('steps once for each notch of a mouse turned slowly', () => {
    expect(stepsIn(play(evenly(4, 500, 100)))).toHaveLength(4)
  })

  it('makes one step of a push and the long fall after it, and keeps the page still throughout', () => {
    const falling = Array.from({ length: 120 }, (_, index) => ({ at: index * 10, deltaY: 120 * 0.96 ** index }))
    const acts = play(falling).map(({ act }) => act)
    expect(acts[0]).toBe('step')
    expect(new Set(acts.slice(1))).toEqual(new Set(['swallow']))
  })

  it('leaves a gesture that began as a scroll to the list, past its end, until the hand stops', () => {
    const scroll = evenly(10, 10, 40).map((turn, index) => ({ ...turn, canScroll: index < 5 }))
    expect(new Set(play(scroll).map(({ act }) => act))).toEqual(new Set(['scroll']))

    const acts = play([...scroll, { at: 400, deltaY: 40 }])
    expect(acts.at(-1)?.act).toBe('step')
  })

  it('never turns a step into a scroll when a list comes under the pointer', () => {
    const [step, next] = play([
      { at: 0, deltaY: 40 },
      { at: 10, deltaY: 40, canScroll: true },
    ])
    expect([step.act, next.act]).toEqual(['step', 'swallow'])
  })

  it.each([
    ['sideways', { deltaX: 50, deltaY: 20 }],
    ['held with a key, or a pinch', { deltaY: 50, isHeld: true }],
    ['of nothing', { deltaY: 0 }],
  ])('ignores a turn that is %s, and the gesture under way with it', (_case, turn) => {
    const [step, ignored, next] = play([
      { at: 0, deltaY: 40 },
      { at: 10, ...turn },
      { at: 20, deltaY: 40 },
    ])
    expect([step.act, ignored.act, next.act]).toEqual(['step', 'ignore', 'swallow'])
  })

  it('waits for a tiny turn to grow before it steps, and holds the page meanwhile', () => {
    const acts = play([
      { at: 0, deltaY: 1 },
      { at: 8, deltaY: 5 },
      { at: 16, deltaY: 12 },
    ]).map(({ act }) => act)
    expect(acts).toEqual(['swallow', 'swallow', 'step'])
  })
})
