import { PICTURE_VERSION } from '../plant/pictureVersion'

// The shut house as a picture: for the Simple view, and for the house until the
// 3D code has arrived. Rendered with the plants' (npm run pictures).
export const SHUT_PICTURES = { lit: 'house-lit', unlit: 'house-unlit' } as const

// A page draws it this many pixels square.
export const SHUT_PICTURE_PX = 300

export function shutPictureUrl(isLit: boolean): string {
  const name = isLit ? SHUT_PICTURES.lit : SHUT_PICTURES.unlit
  return `/plants/${name}.webp?v=${PICTURE_VERSION}`
}
