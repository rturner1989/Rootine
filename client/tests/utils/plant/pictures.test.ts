import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pictureDigest } from '../../../scripts/plant/picture-digest.mjs'
import { roomPictureName } from '../../../src/utils/house/roomPictures'
import { ROOM_KINDS } from '../../../src/utils/house/rooms'
import { SHUT_PICTURES } from '../../../src/utils/house/shutPictures'
import { PLANT_LOOKS, pictureName, pictureUrl } from '../../../src/utils/plant/pictures'
import { PICTURE_VERSION } from '../../../src/utils/plant/pictureVersion'
import { plantRecord, speciesRecord } from '../../helpers/records'

const pictureFolder = resolve(__dirname, '../../../public/plants')
const names = PLANT_LOOKS.map(pictureName)
// The shut house and the kinds of room are rendered with the plants, and share their
// folder and fingerprint.
const allNames = [...names, ...Object.values(SHUT_PICTURES), ...ROOM_KINDS.map(roomPictureName)]

describe('plant pictures', () => {
  it('has 168 looks, each with its own name', () => {
    expect(names).toHaveLength(168)
    expect(new Set(names).size).toBe(168)
  })

  it('shares a picture between natures only when thriving', () => {
    const thirsty = (personality: 'dramatic' | 'stoic') =>
      pictureName({ shape: 'fern', healthState: 'thirsty', personality })

    expect(thirsty('dramatic')).not.toBe(thirsty('stoic'))
    expect(pictureName({ shape: 'fern', healthState: 'thriving', personality: 'dramatic' })).toBe(
      pictureName({ shape: 'fern', healthState: 'thriving', personality: 'stoic' }),
    )
  })

  it("addresses a plant's picture by its shape, state and nature, past the browser's cache", () => {
    const plant = plantRecord({
      health_state: 'thirsty',
      species: speciesRecord({ shape: 'cactus', personality: 'prickly' }),
    })

    expect(pictureUrl(plant)).toBe(`/plants/cactus-thirsty-prickly.webp?v=${PICTURE_VERSION}`)
  })

  it('draws a plant with no species as leafy and chill', () => {
    expect(pictureUrl(plantRecord({ species: null, health_state: 'struggling' }))).toBe(
      `/plants/leafy-struggling-chill.webp?v=${PICTURE_VERSION}`,
    )
  })

  it('has 178 files: one for every look and kind of room, the shut house lit and unlit, and none left over', () => {
    const missing = allNames.filter((name) => !existsSync(resolve(pictureFolder, `${name}.webp`)))
    const files = readdirSync(pictureFolder).filter((file) => file.endsWith('.webp'))
    const extra = files.filter((file) => !allNames.includes(file.replace(/\.webp$/, '')))

    expect(missing, 'missing pictures: run npm run pictures').toEqual([])
    expect(extra, 'pictures nothing uses').toEqual([])
    expect(files).toHaveLength(178)
  })

  it('has no two pictures alike, so every look shows', () => {
    const hashes = allNames.map((name) =>
      createHash('sha256')
        .update(readFileSync(resolve(pictureFolder, `${name}.webp`)))
        .digest('hex'),
    )

    expect(new Set(hashes).size).toBe(hashes.length)
  })

  it('carries the fingerprint of the files as they are', () => {
    expect(PICTURE_VERSION, 'stale fingerprint: run npm run pictures').toBe(pictureDigest(pictureFolder))
  })
})
