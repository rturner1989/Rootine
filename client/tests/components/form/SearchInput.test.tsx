import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type RefObject, useRef, useState } from 'react'
import { describe, expect, it } from 'vitest'
import SearchInput from '../../../src/components/form/SearchInput'

type FieldProps = { role?: string; inputRef?: RefObject<HTMLInputElement | null> }

function Field({ role, inputRef }: FieldProps) {
  const [query, setQuery] = useState('fern')
  return <SearchInput value={query} onChange={setQuery} placeholder="Search species" role={role} inputRef={inputRef} />
}

function FieldFocusedByItsParent() {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" onClick={() => inputRef.current?.focus()}>
        Go to the field
      </button>
      <Field inputRef={inputRef} />
    </>
  )
}

describe('SearchInput', () => {
  it('empties and keeps focus in the field when cleared', async () => {
    render(<Field />)
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))

    expect(screen.getByRole('searchbox', { name: 'Search species' })).toHaveValue('')
    expect(screen.getByRole('searchbox')).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()
  })

  it("keeps focus when cleared, and stays in its parent's reach, when the parent holds the ref", async () => {
    render(<FieldFocusedByItsParent />)
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(screen.getByRole('searchbox')).toHaveFocus()

    await userEvent.tab({ shift: true })
    await userEvent.click(screen.getByRole('button', { name: 'Go to the field' }))
    expect(screen.getByRole('searchbox')).toHaveFocus()
  })

  it('passes other attributes to the input', () => {
    render(<Field role="combobox" />)
    expect(screen.getByRole('combobox', { name: 'Search species' })).toBeInTheDocument()
  })
})
