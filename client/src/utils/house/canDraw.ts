// Asked on a throwaway canvas whose context is let go at once, so checks never
// pile up contexts. It needs none of the 3D code, so anything may ask.
export function canDrawHouse(): boolean {
  const context = document.createElement('canvas').getContext('webgl2')
  context?.getExtension('WEBGL_lose_context')?.loseContext()
  return Boolean(context)
}
