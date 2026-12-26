import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Stage } from '../scene/stage'
import type { HouseRoom } from '../utils/house'

// clearLeft: pixels on the left that the cards cover; the house fits to their right.
export type HouseProps = {
  rooms: HouseRoom[]
  clearLeft: number
  onFailed: () => void
}

// The React Compiler can't compile import() inside a component, so it lives here.
const loadStage = () => import('../scene/stage')

// Checked on a throwaway canvas whose context is let go at once, so a browser
// without 3D never loads the 3D code and checks never pile up contexts.
function hasWebGL2(): boolean {
  const context = document.createElement('canvas').getContext('webgl2')
  context?.getExtension('WEBGL_lose_context')?.loseContext()
  return Boolean(context)
}

// Starts the 3D code downloading beside Home's data, rather than after it. The
// house's own import() later joins this one; a failure is left for it to report.
export function preloadStage() {
  if (hasWebGL2()) loadStage().catch(() => {})
}

// The one door from React into scene/. The canvas and its stage are made once for
// a visit and survive refetches and changes of query string; the stage is told
// new rooms and decides what to redraw. It is loaded with import(), not
// React.lazy, which remembers a failed import for good (house doc §9.6).
export default function House({ rooms, clearLeft, onFailed }: HouseProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const [hasDrawn, setHasDrawn] = useState(false)

  const fail = useEffectEvent(() => onFailed())
  const showLatest = useEffectEvent((stage: Stage) => {
    stage.clearLeft(clearLeft)
    stage.show(rooms)
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (!hasWebGL2()) {
      fail()
      return
    }

    let isCancelled = false
    // The catch takes a failed import and a renderer that will not start alike.
    loadStage()
      .then(({ createStage }) => {
        if (isCancelled) return

        const stage = createStage(canvas, { onFirstFrame: () => setHasDrawn(true), onLost: fail })
        stageRef.current = stage
        showLatest(stage)
      })
      .catch(() => {
        if (!isCancelled) fail()
      })
    return () => {
      isCancelled = true
      stageRef.current?.destroy()
      stageRef.current = null
    }
  }, [])

  useEffect(() => {
    stageRef.current?.show(rooms)
  }, [rooms])

  useEffect(() => {
    stageRef.current?.clearLeft(clearLeft)
  }, [clearLeft])

  return (
    <div className="absolute inset-0">
      <Link
        to="/"
        state={{ focusHeading: true }}
        className="absolute top-0 z-20 px-3.5 py-1.5 rounded-full bg-paper text-xs font-extrabold text-emerald no-underline opacity-0 pointer-events-none transition-opacity focus-visible:opacity-100 focus-visible:pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald"
        style={{ left: clearLeft }}
      >
        Skip the drawing: list rooms and plants
      </Link>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Your house"
        data-drawn={hasDrawn || undefined}
        className="block w-full h-full"
      />
    </div>
  )
}
