import { describe, expect, it } from 'vitest'
import { shutPictureUrl } from '../../../src/utils/house/shutPictures'
import { PICTURE_VERSION } from '../../../src/utils/plant/pictureVersion'

describe('shutPictureUrl', () => {
  it("names the lit or the unlit picture, past the browser's cache", () => {
    expect(shutPictureUrl(true)).toBe(`/plants/house-lit.webp?v=${PICTURE_VERSION}`)
    expect(shutPictureUrl(false)).toBe(`/plants/house-unlit.webp?v=${PICTURE_VERSION}`)
  })
})
