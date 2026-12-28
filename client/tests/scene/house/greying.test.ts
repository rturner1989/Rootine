import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type WebGLProgramParametersWithUniforms } from 'three'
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
  it('teaches every material under a root to grey, once, sharing the scene-wide values', () => {
    const material = new MeshStandardMaterial()
    const root = new Group()
    root.add(new Mesh(new BoxGeometry(), material), new Mesh(new BoxGeometry(), material))
    const greying = createGreying()
    greying.apply(root)
    const compile = material.onBeforeCompile
    greying.apply(root)

    expect(material.onBeforeCompile).toBe(compile)
    const shader = fakeShader()
    compile.call(material, shader, undefined as never)
    expect(shader.uniforms.houseDim).toBe(greying.dim)
    expect(shader.uniforms.litRooms).toBe(greying.litRooms)
    expect(shader.fragmentShader).toContain('houseDim')
    expect(shader.vertexShader).toContain('vGreyWorld')
  })

  it('teaches a list of materials to grey, for parts no plant has drawn yet', () => {
    const material = new MeshStandardMaterial()
    const greying = createGreying()
    greying.applyToMaterials([material])
    const shader = fakeShader()
    material.onBeforeCompile.call(material, shader, undefined as never)
    expect(shader.uniforms.houseDim).toBe(greying.dim)
  })

  it('keeps each scene its own values, so two stages never share a lit room', () => {
    expect(createGreying().dim).not.toBe(createGreying().dim)
  })
})
