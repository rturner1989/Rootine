import { act, fireEvent, render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import PlantPicture from '../../../src/components/home/PlantPicture'
import { plantRecord, speciesRecord } from '../../helpers/records'

const species = speciesRecord({ shape: 'tree', personality: 'needy' })

function images(container: HTMLElement) {
  return [...container.querySelectorAll('img')]
}

describe('PlantPicture', () => {
  it("shows the plant's picture as decoration", () => {
    const { container } = render(<PlantPicture plant={plantRecord({ health_state: 'thirsty', species })} />)

    expect(images(container)[0].getAttribute('src')).toMatch(/^\/plants\/tree-thirsty-needy\.webp\?v=/)
    expect(images(container)[0]).toHaveAttribute('alt', '')
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  })

  it('hides a failed picture at once and keeps its box', () => {
    const { container } = render(<PlantPicture plant={plantRecord({ health_state: 'thirsty', species })} />)

    act(() => {
      fireEvent.error(images(container)[0])
    })

    expect(images(container)[0]).toHaveClass('invisible')
    expect(container.firstElementChild).toHaveClass('w-[90px]', 'h-[105px]')
  })

  it("shows the next state's picture after one failed", async () => {
    const { container, rerender } = render(<PlantPicture plant={plantRecord({ health_state: 'thirsty', species })} />)
    act(() => {
      fireEvent.error(images(container)[0])
    })

    rerender(<PlantPicture plant={plantRecord({ health_state: 'thriving', species })} />)

    await expect
      .poll(() => images(container).map((image) => image.getAttribute('src')))
      .toEqual([expect.stringMatching(/^\/plants\/tree-thriving\.webp/)])
    expect(images(container)[0]).not.toHaveClass('invisible')
  })

  it('ends on the last picture when the state changes twice', async () => {
    const { container, rerender } = render(
      <PlantPicture plant={plantRecord({ health_state: 'struggling', species })} />,
    )

    rerender(<PlantPicture plant={plantRecord({ health_state: 'thirsty', species })} />)
    rerender(<PlantPicture plant={plantRecord({ health_state: 'thriving', species })} />)

    await expect
      .poll(() => images(container).map((image) => image.getAttribute('src')))
      .toEqual([expect.stringMatching(/^\/plants\/tree-thriving\.webp/)])
  })
})
