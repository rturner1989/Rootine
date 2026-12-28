import {
  type Camera,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { COLOURS } from './colours'

// The green glow round the lit room, as the prototype has it: a soft halo round
// its whole outline, not a mark on its floor. Drawn after the frame, in three
// steps, and only while a room is lit:
//
//   1. the room alone, white on black, into a half-size picture (its outline)
//   2. that picture blurred at quarter size
//   3. the blur laid over the frame in green, only outside the outline

const GLOW_LAYER = 1
const BLUR_ROUNDS = 2
const FULL_SCREEN_VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

export type Glow = {
  setGlowing: (object: Object3D | null) => void
  resize: (renderer: WebGLRenderer) => void
  draw: (renderer: WebGLRenderer, scene: Scene, camera: Camera, strength: number) => void
  dispose: () => void
}

export function createGlow(): Glow {
  const outlineMaterial = new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide })
  const outlineTarget = new WebGLRenderTarget(2, 2, { depthBuffer: true, type: UnsignedByteType })
  const blurTargets = [
    new WebGLRenderTarget(2, 2, { depthBuffer: false }),
    new WebGLRenderTarget(2, 2, { depthBuffer: false }),
  ]
  const blurMaterial = new ShaderMaterial({
    uniforms: { source: { value: null }, step: { value: new Vector2() } },
    vertexShader: FULL_SCREEN_VERTEX,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D source;
      uniform vec2 step;
      void main() {
        float sum = texture2D(source, vUv).r * 0.227;
        sum += (texture2D(source, vUv + step * 1.38).r + texture2D(source, vUv - step * 1.38).r) * 0.316;
        sum += (texture2D(source, vUv + step * 3.23).r + texture2D(source, vUv - step * 3.23).r) * 0.07;
        gl_FragColor = vec4(vec3(sum), 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  })
  const colour = new Vector3(...hexToRgb(COLOURS.leaf))
  const overlayMaterial = new ShaderMaterial({
    uniforms: {
      outline: { value: outlineTarget.texture },
      blurred: { value: blurTargets[1].texture },
      colour: { value: colour },
      strength: { value: 0 },
    },
    vertexShader: FULL_SCREEN_VERTEX,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D outline;
      uniform sampler2D blurred;
      uniform vec3 colour;
      uniform float strength;
      void main() {
        float inside = texture2D(outline, vUv).r;
        float halo = clamp(texture2D(blurred, vUv).r * 2.2, 0.0, 1.0);
        gl_FragColor = vec4(colour, halo * (1.0 - inside) * strength);
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })
  const screenGeometry = new PlaneGeometry(2, 2)
  const screen = new Mesh(screenGeometry, blurMaterial)
  screen.frustumCulled = false
  const screenScene = new Scene()
  screenScene.add(screen)
  const screenCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  let glowing: Object3D | null = null

  function setGlowing(object: Object3D | null) {
    if (object === glowing) return

    glowing?.traverse((child) => child.layers.disable(GLOW_LAYER))
    object?.traverse((child) => child.layers.enable(GLOW_LAYER))
    glowing = object
  }

  function resize(renderer: WebGLRenderer) {
    const size = renderer.getDrawingBufferSize(new Vector2())
    outlineTarget.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2))
    for (const target of blurTargets) target.setSize(Math.ceil(size.x / 4), Math.ceil(size.y / 4))
  }

  function draw(renderer: WebGLRenderer, scene: Scene, camera: Camera, strength: number) {
    if (!glowing || strength < 0.01) return

    const seen = camera.layers.mask
    const clearAlpha = renderer.getClearAlpha()
    const shadowsUpdate = renderer.shadowMap.needsUpdate
    scene.overrideMaterial = outlineMaterial
    camera.layers.set(GLOW_LAYER)
    renderer.setClearColor(0x000000, 1)
    renderer.setRenderTarget(outlineTarget)
    renderer.clear()
    renderer.render(scene, camera)
    scene.overrideMaterial = null
    camera.layers.mask = seen
    renderer.setClearColor(0x000000, clearAlpha)
    renderer.shadowMap.needsUpdate = shadowsUpdate

    screen.material = blurMaterial
    let source = outlineTarget.texture
    for (let round = 0; round < BLUR_ROUNDS; round++) {
      for (const [index, across] of [
        [0, true],
        [1, false],
      ] as const) {
        const target = blurTargets[index]
        blurMaterial.uniforms.source.value = source
        blurMaterial.uniforms.step.value.set(across ? 1 / target.width : 0, across ? 0 : 1 / target.height)
        renderer.setRenderTarget(target)
        renderer.render(screenScene, screenCamera)
        source = target.texture
      }
    }

    screen.material = overlayMaterial
    overlayMaterial.uniforms.strength.value = strength
    renderer.setRenderTarget(null)
    const autoClear = renderer.autoClear
    renderer.autoClear = false
    renderer.render(screenScene, screenCamera)
    renderer.autoClear = autoClear
  }

  function dispose() {
    setGlowing(null)
    outlineMaterial.dispose()
    blurMaterial.dispose()
    overlayMaterial.dispose()
    screenGeometry.dispose()
    outlineTarget.dispose()
    for (const target of blurTargets) target.dispose()
  }

  return { setGlowing, resize, draw, dispose }
}

function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16)
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255]
}
