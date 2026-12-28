import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import SpeciesName from '../../../src/components/plants/SpeciesName'
import type { SpeciesSearchResult } from '../../../src/types/species'

const SNAKE_PLANT: SpeciesSearchResult = {
  id: null,
  perenual_id: 42,
  common_name: 'Snake Plant',
  scientific_name: 'Dracaena trifasciata',
  image_url: null,
  source: 'perenual',
}

describe('SpeciesName', () => {
  it('shows the common name over the scientific one', () => {
    render(<SpeciesName species={SNAKE_PLANT} />)

    expect(screen.getByText('Snake Plant')).toHaveClass('font-bold', 'truncate')
    expect(screen.getByText('Dracaena trifasciata')).toHaveClass('italic', 'truncate')
  })

  it('leaves the scientific line out when there is none', () => {
    render(<SpeciesName species={{ ...SNAKE_PLANT, scientific_name: null }} />)

    expect(screen.getByText('Snake Plant').parentElement?.children).toHaveLength(1)
  })
})
