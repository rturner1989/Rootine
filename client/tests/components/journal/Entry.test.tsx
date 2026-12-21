import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Entry from '../../../src/components/journal/Entry'
import type { JournalEntry } from '../../../src/types/journal'
import { ONE_OF_EACH_NEW_KIND, rainEntry, writtenEntry } from '../../helpers/journal'

const UNDO = /^It didn't rain here/

function renderEntry(entry: JournalEntry, onUndoRain = vi.fn()) {
  return render(
    <ul>
      <Entry entry={entry} onUndoRain={onUndoRain} />
    </ul>,
  )
}

describe('Entry', () => {
  it.each([
    [writtenEntry('note', { body: 'New leaf.' }), 'Wrote about Monty', 'New leaf.', '📝'],
    [writtenEntry('note', { plant: null, body: 'Heating on.' }), 'Wrote an entry', 'Heating on.', '📝'],
    [writtenEntry('problem', { body: 'Brown tips.' }), 'Something looks wrong with Monty', 'Brown tips.', '🩺'],
    [writtenEntry('repotted', { body: 'Fresh soil.' }), 'Repotted Monty', 'Fresh soil.', '📝'],
    [writtenEntry('cutting', { body: 'In water.' }), 'Took a cutting from Monty', 'In water.', '📝'],
    [writtenEntry('pruned', { body: 'Two stems.' }), 'Pruned Monty', 'Two stems.', '📝'],
    [writtenEntry('treated', { body: 'Neem oil.' }), 'Treated Monty', 'Neem oil.', '📝'],
    [rainEntry(['Olive']), 'Rain watered Olive', '6.8 mm', '🌧️'],
    [rainEntry(['Olive', 'Basil', 'Bay']), 'Rain watered 3 plants', 'Olive, Basil, Bay · 6.8 mm', '🌧️'],
  ])('draws %o in its own words', (entry, primaryLine, secondaryLine, icon) => {
    renderEntry(entry)

    expect(screen.getByText(primaryLine)).toBeInTheDocument()
    expect(screen.getByText(secondaryLine)).toBeInTheDocument()
    expect(screen.getByText(icon)).toBeInTheDocument()
  })

  it.each([
    [{ height_cm: 42.5 }, '42.5 cm'],
    [{ new_leaves: 1 }, '1 new leaf'],
    [{ height_cm: 42.5, new_leaves: 0 }, '42.5 cm'],
    [{ height_cm: 42.5, new_leaves: 2, body: 'Moved it.' }, '42.5 cm · 2 new leaves · Moved it.'],
  ])('reads a measurement of %o without gaps', (parts, secondaryLine) => {
    renderEntry(writtenEntry('measurement', parts))

    expect(screen.getByText('Measured Monty')).toBeInTheDocument()
    expect(screen.getByText(secondaryLine)).toBeInTheDocument()
    expect(screen.getByText('📏')).toBeInTheDocument()
  })

  it('offers the undo on a rainy day only', () => {
    for (const entry of ONE_OF_EACH_NEW_KIND) {
      const { unmount } = renderEntry(entry)
      expect(screen.queryAllByRole('button', { name: UNDO })).toHaveLength(entry.kind === 'rain' ? 1 : 0)
      unmount()
    }
  })

  it('reports which rainy day to undo', async () => {
    const onUndoRain = vi.fn()
    const entry = rainEntry(['Olive'])
    renderEntry(entry, onUndoRain)

    await userEvent.click(screen.getByRole('button', { name: UNDO }))
    expect(onUndoRain).toHaveBeenCalledWith(entry)
  })
})
