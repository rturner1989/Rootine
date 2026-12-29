import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { Ref } from 'react'
import Action from '../ui/Action'

export type PlotProps = {
  buttonRef: Ref<HTMLButtonElement>
  onElement: (element: HTMLElement | null) => void
  onHover: (isHovered: boolean) => void
  onFocus: () => void
  onChoose: () => void
}

// The empty plot's button, over the dashed outline the scene draws. The stage
// places the wrapper at the plot's centre; pointing at the button or focusing it
// lights the outline as pointing at the plot in the drawing does.
export default function Plot({ buttonRef, onElement, onHover, onFocus, onChoose }: PlotProps) {
  return (
    <div
      ref={(element) => {
        onElement(element)
        return () => onElement(null)
      }}
      className="house-label z-10"
    >
      <Action
        ref={buttonRef}
        variant="unstyled"
        onClick={onChoose}
        onPointerEnter={() => onHover(true)}
        onPointerLeave={() => onHover(false)}
        onFocus={() => {
          onHover(true)
          onFocus()
        }}
        onBlur={() => onHover(false)}
        className="flex w-max -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.08em] whitespace-nowrap text-emerald"
      >
        <FontAwesomeIcon icon={faPlus} className="w-2.5 h-2.5" aria-hidden="true" />
        Add a space
      </Action>
    </div>
  )
}
