import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import AnimatedHeight from '../../../src/components/ui/AnimatedHeight'

afterEach(() => vi.restoreAllMocks())

it("takes its content's height, clipping while it changes", async () => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(120)
  render(
    <AnimatedHeight>
      <p>Results</p>
    </AnimatedHeight>,
  )

  const box = screen.getByText('Results').parentElement?.parentElement
  await waitFor(() => expect(box).toHaveStyle({ height: '120px' }))
  expect(box).toHaveClass('overflow-clip')
})
