import { BoxGeometry, Group, Mesh, MeshStandardMaterial, OrthographicCamera, Scene, type WebGLRenderer } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createGlow } from '../../src/scene/glow'

describe('createGlow', () => {
  it('marks only the glowing room, moves the mark at once, and clears it', () => {
    const glow = createGlow()
    const first = new Group().add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()))
    const second = new Group().add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()))

    glow.setGlowing(first)
    expect(first.children[0].layers.isEnabled(1)).toBe(true)
    glow.setGlowing(second)
    expect(first.children[0].layers.isEnabled(1)).toBe(false)
    expect(second.children[0].layers.isEnabled(1)).toBe(true)
    glow.setGlowing(null)
    expect(second.children[0].layers.isEnabled(1)).toBe(false)
    glow.dispose()
  })

  it('draws nothing while no room glows or the glow has faded', () => {
    const glow = createGlow()
    const renderer = { render: vi.fn(), setRenderTarget: vi.fn() } as unknown as WebGLRenderer
    glow.draw(renderer, new Scene(), new OrthographicCamera(), 1)
    glow.setGlowing(new Group())
    glow.draw(renderer, new Scene(), new OrthographicCamera(), 0)

    expect(renderer.render).not.toHaveBeenCalled()
    glow.dispose()
  })
})
