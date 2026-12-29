import { type Material, Vector3, Vector4, type WebGLProgramParametersWithUniforms } from 'three'
import { COLOURS } from '../colours'

// Greys the house round the lit room, as the 3D test does. Materials are shared
// by every room, so a room can't be greyed by changing its materials: instead
// each pixel asks, as it is drawn, whether it lies outside the lit rooms on the
// floor plan, and fades toward dark grey if so.
//
//   dim        0 to 1: how far every unlit room has gone dark and grey
//   litRooms   up to two rooms kept lit, as min x, min z, max x, max z: the one
//              coming on and the one going off, which is the crossfade
//   litShares  how lit each of those two is, 0 to 1
//   wash       0 to 1: how far everything unlit has gone grey and faded into
//              the paper, light rather than dark: the house stepped back
//              behind a plant, as the prototype draws it
//
// This replaces three.js's own `colorspace_fragment` piece, which is why three
// is pinned to an exact version: a bump means checking the piece still exists.

const LIGHT_SPILL_METRES = '0.45'
// What an unlit room's colours are multiplied by: the paper copy's dark grey.
const UNLIT_TINT = 0.46
// How far a stepped-back house fades toward the paper: the prototype's 35% opacity.
const WASH_FADE = 0.65

// The paper as the screen shows it. The shader mixes after colours are
// prepared for the screen, so this is the hex as written, not three's linear form.
function screenColour(hex: string): Vector3 {
  const value = Number.parseInt(hex.slice(1), 16)
  return new Vector3((value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255)
}

export type Greying = {
  dim: { value: number }
  wash: { value: number }
  litRooms: { value: [Vector4, Vector4] }
  litShares: { value: [number, number] }
  applyToMaterials: (materials: Material[]) => void
}

export function createGreying(): Greying {
  const dim = { value: 0 }
  const wash = { value: 0 }
  const paper = { value: screenColour(COLOURS.paper) }
  const litRooms: { value: [Vector4, Vector4] } = { value: [new Vector4(), new Vector4()] }
  const litShares: { value: [number, number] } = { value: [0, 0] }
  const tint = { value: new Vector3(UNLIT_TINT, UNLIT_TINT, UNLIT_TINT) }

  function addGreying(shader: WebGLProgramParametersWithUniforms) {
    shader.uniforms.houseDim = dim
    shader.uniforms.litRooms = litRooms
    shader.uniforms.litShares = litShares
    shader.uniforms.dimTint = tint
    shader.uniforms.houseWash = wash
    shader.uniforms.washColour = paper
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGreyWorld;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvGreyWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vGreyWorld;\nuniform float houseDim;\nuniform vec4 litRooms[2];\nuniform float litShares[2];\nuniform vec3 dimTint;\nuniform float houseWash;\nuniform vec3 washColour;',
      )
      .replace(
        '#include <colorspace_fragment>',
        `#include <colorspace_fragment>
        if (houseDim > 0.001 || houseWash > 0.001) {
          float lit = 0.0;
          for (int room = 0; room < 2; room++) {
            vec2 outside = max(max(litRooms[room].xy - vGreyWorld.xz, vGreyWorld.xz - litRooms[room].zw), 0.0);
            lit = max(lit, litShares[room] * (1.0 - smoothstep(0.0, ${LIGHT_SPILL_METRES}, length(outside))));
          }
          float unlit = houseDim * (1.0 - lit);
          float washed = houseWash * (1.0 - lit);
          float grey = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(grey), max(unlit, washed));
          gl_FragColor.rgb *= mix(vec3(1.0), dimTint, unlit);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, washColour, washed * ${WASH_FADE});
        }`,
      )
  }

  function applyToMaterials(materials: Material[]) {
    for (const material of materials) {
      if (material.userData.greys) continue

      material.userData.greys = true
      material.onBeforeCompile = addGreying
      material.needsUpdate = true
    }
  }

  return { dim, wash, litRooms, litShares, applyToMaterials }
}
