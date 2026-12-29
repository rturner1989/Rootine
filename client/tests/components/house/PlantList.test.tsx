import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import PlantList, { type PlantListProps } from '../../../src/components/house/PlantList'
import { careLine } from '../../../src/utils/care/status'
import { plantRecord } from '../../helpers/records'

const monty = plantRecord({ id: 1, nickname: 'Monty', care_due: ['water'], days_until_water: -2 })
const fern = plantRecord({ id: 2, nickname: 'Fern', care_due: ['feed'], days_until_feed: 0 })

function renderList(overrides: Partial<PlantListProps> = {}) {
  const props: PlantListProps = {
    eyebrow: 'Kitchen · needs care',
    title: '2 more in Kitchen',
    plants: [monty, fern],
    onOpen: vi.fn(),
    focusPlantId: null,
    ...overrides,
  }
  render(<PlantList {...props} />)
  return props
}

describe('PlantList', () => {
  it('shows its eyebrow and title', () => {
    renderList()

    expect(screen.getByText('Kitchen · needs care')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: '2 more in Kitchen' })).toBeInTheDocument()
  })

  it('lists each plant with its care line', () => {
    renderList()

    const rows = screen.getAllByRole('button')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Monty')
    expect(rows[0]).toHaveTextContent(careLine(monty))
    expect(rows[1]).toHaveTextContent('Fern')
    expect(rows[1]).toHaveTextContent(careLine(fern))
  })

  it('opens the plant whose row is pressed', async () => {
    const { onOpen } = renderList()

    await userEvent.click(screen.getByRole('button', { name: /^Fern/ }))
    expect(onOpen).toHaveBeenCalledWith(2)
  })

  it('puts focus on the row of the plant it was left for', () => {
    renderList({ focusPlantId: 2 })

    expect(screen.getByRole('button', { name: /^Fern/ })).toHaveFocus()
  })

  it('leaves focus alone without a plant to return to', () => {
    renderList()

    expect(document.body).toHaveFocus()
  })
})
