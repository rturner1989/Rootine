// Every colour the scene draws with. A key is its stylesheet name in camelCase:
// an app token (`--color-leaf`) where there is one, otherwise one of the
// scene's own (`--scene-dry-leaf`). colours.test.ts holds the two together.
export const COLOURS = {
  leaf: '#32c456',
  leafDeep: '#188633',
  lime: '#86db65',
  terracotta: '#e98b66',
  soil: '#6f5a45',
  trunk: '#a98a63',
  dryLeaf: '#e6c765',
  succulent: '#7fcf9b',
  succulentDeep: '#4ba673',
  cactus: '#4fae6d',
  olive: '#9cc48a',
  lightSun: '#fff8ee',
  lightSky: '#ffffff',
  lightGround: '#d9f2dc',
} as const

export type SceneColour = keyof typeof COLOURS
