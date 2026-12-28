import { MeshStandardMaterial, type WebGLProgramParametersWithUniforms } from 'three'
import { describe, expect, it } from 'vitest'
import { createGreying } from '../../../src/scene/house/greying'

function fakeShader(): WebGLProgramParametersWithUniforms {
  return {
    uniforms: {},
    vertexShader: '#include <common>\n#include <begin_vertex>',
    fragmentShader: '#include <common>\n#include <colorspace_fragment>',
  } as unknown as WebGLProgramParametersWithUniforms
}

describe('createGreying', () => {
  it('teaches each material to grey, once, sharing the scene-wide values', () => {
    const material = new MeshStandardMaterial()
    const greying = createGreying()
    greying.applyToMaterials([material, material])
    const compile = material.onBeforeCompile
    greying.applyToMaterials([material])

    expect(material.onBeforeCompile).toBe(compile)
    const shader = fakeShader()
    compile.call(material, shader, undefined as never)
    expect(shader.uniforms.houseDim).toBe(greying.dim)
    expect(shader.uniforms.litRooms).toBe(greying.litRooms)
    expect(shader.fragmentShader).toContain('houseDim')
    expect(shader.vertexShader).toContain('vGreyWorld')
  })

  it('keeps each scene its own values, so two stages never share a lit room', () => {
    expect(createGreying().dim).not.toBe(createGreying().dim)
  })
})
