import { describe, expect, it } from 'vitest'
import { emptyRoomLine, roomFacts, waitingLine } from '../../../src/utils/home/roomWords'
import { plantRecord, spaceRecord } from '../../helpers/records'

describe('roomFacts', () => {
  it('counts the plants and names the light and humidity of an indoor room', () => {
    const kitchen = spaceRecord({ category: 'indoor', light_level: 'bright', humidity_level: 'humid' })

    expect(roomFacts(kitchen, 2)).toBe('2 plants · Bright light · humid humidity')
    expect(roomFacts(kitchen, 1)).toMatch(/^1 plant · /)
  })

  it('says only outdoors for an outdoor one', () => {
    expect(roomFacts(spaceRecord({ category: 'outdoor' }), 0)).toBe('0 plants · outdoors')
  })
})

describe('emptyRoomLine', () => {
  it('names the light of an indoor room, and the open air of an outdoor one', () => {
    const roomToSpare = 'and room to spare. The first plant to move in gets the best spot.'

    expect(emptyRoomLine(spaceRecord({ category: 'indoor', light_level: 'low' }))).toBe(`Low light ${roomToSpare}`)
    expect(emptyRoomLine(spaceRecord({ category: 'outdoor', light_level: 'low' }))).toBe(`Open air ${roomToSpare}`)
  })
})

describe('waitingLine', () => {
  const named = (...names: string[]) => names.map((nickname, index) => plantRecord({ id: index + 1, nickname }))

  it.each([
    [['Monty'], 'Monty is waiting on you.'],
    [['Monty', 'Fern'], 'Monty and Fern are waiting on you.'],
    [['Monty', 'Fern', 'Basil'], 'Monty, Fern and Basil are waiting on you.'],
  ])('names %j', (names, line) => {
    expect(waitingLine(named(...names))).toBe(line)
  })
})
