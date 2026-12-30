import { type Ref, useEffect, useRef } from 'react'
import { PAGE_HEADING_ID } from '../../utils/home/headings'
import Action from '../ui/Action'
import Emphasis from '../ui/Emphasis'
import Heading from '../ui/Heading'

export type HomeFailedProps = {
  onRetry: () => void
  headingRef: Ref<HTMLHeadingElement>
}

// What stands beside the shut house when Home could not load, in either view. Try again takes focus as it
// appears, as the shared error page's does, so Enter is enough.
export default function HomeFailed({ onRetry, headingRef }: HomeFailedProps) {
  const retryRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const frame = requestAnimationFrame(() => retryRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <>
      <p className="eyebrow-label text-coral-deep">Something went wrong</p>
      <Heading ref={headingRef} id={PAGE_HEADING_ID} tabIndex={-1} className="text-ink">
        The house would not <Emphasis>open</Emphasis>
      </Heading>
      <p className="text-sm leading-normal text-ink-soft">
        We could not load your rooms and plants. Nothing is lost. Try again in a moment.
      </p>
      <Action ref={retryRef} variant="flat-primary" onClick={onRetry}>
        Try again
      </Action>
    </>
  )
}
