import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import SearchInput from '../../../src/components/search/SearchInput'

function Field({ role }: { role?: string }) {
  const [query, setQuery] = useState('fern')
  return <SearchInput value={query} onChange={setQuery} placeholder="Search species" role={role} />
}

describe('SearchInput', () => {
  it('empties and keeps focus in the field when cleared', async () => {
    render(<Field />)
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))

    expect(screen.getByRole('searchbox', { name: 'Search species' })).toHaveValue('')
    expect(screen.getByRole('searchbox')).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()
  })

  it('passes other attributes to the input', () => {
    render(<Field role="combobox" />)
    expect(screen.getByRole('combobox', { name: 'Search species' })).toBeInTheDocument()
  })
})
