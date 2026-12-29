import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useRef } from 'react'
import type { SearchGroup, SearchResult } from '../../hooks/useSearchGroups'
import Action from '../ui/Action'
import Skeleton from '../ui/Skeleton'

type ResultsProps = {
  id: string
  groups: SearchGroup[]
  highlightedId: string | null
  onChoose: (result: SearchResult) => void
}

export function optionId(listId: string, resultId: string): string {
  return `${listId}-${resultId}`
}

// A listbox may hold only groups and options, so a loading group shows bare
// placeholder rows; the dialog's own status says results are on their way.
//
// Rows are picked from the field, so they take no tab stop, and pressing one
// doesn't pull focus out of it.
export default function Results({ id, groups, highlightedId, onChoose }: ResultsProps) {
  const highlightedRef = useRef<HTMLButtonElement>(null)

  // The highlight moves only on an arrow key, which can step past the edge of
  // the list's scroll. Rows arriving above the highlighted one don't change it,
  // so they scroll nothing.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the id isn't read, its change is the trigger
  useEffect(() => {
    highlightedRef.current?.scrollIntoView({ block: 'nearest' })
  }, [highlightedId])

  function renderResult(result: SearchResult) {
    const isHighlighted = result.id === highlightedId
    return (
      <Action
        key={result.id}
        ref={isHighlighted ? highlightedRef : undefined}
        id={optionId(id, result.id)}
        role="option"
        aria-selected={isHighlighted}
        tabIndex={-1}
        variant="unstyled"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => onChoose(result)}
        className={`flex items-center gap-2.5 w-full p-2 rounded-md text-left transition starting:opacity-0 ${
          isHighlighted ? 'bg-mint/50 ring-2 ring-inset ring-emerald' : 'hover:bg-paper-deep/60'
        }`}
      >
        <span
          aria-hidden="true"
          className="shrink-0 w-7 h-7 rounded-full bg-mint text-emerald flex items-center justify-center"
        >
          <FontAwesomeIcon icon={result.icon} className="w-3 h-3" />
        </span>
        <span className="flex-1 min-w-0 leading-tight">
          <span className="block truncate text-[13px] font-bold text-ink">{result.title}</span>
          <span className="block truncate text-[11px] text-ink-soft">{result.detail}</span>
        </span>
      </Action>
    )
  }

  return (
    <div id={id} role="listbox" aria-label="Search results" className="flex flex-col gap-3">
      {groups.map((group) => {
        if (!group.label) return group.results.map(renderResult)

        const labelId = `${id}-group-${group.label}`.replaceAll(' ', '-')
        return (
          // biome-ignore lint/a11y/useSemanticElements: a listbox group is role="group"; a fieldset is for form controls
          <div key={group.label} role="group" aria-labelledby={labelId}>
            <p
              id={labelId}
              role="presentation"
              className="eyebrow-label text-ink-soft mb-1.5 transition-opacity starting:opacity-0"
            >
              {group.label}
            </p>
            {group.isLoading && <Skeleton.Rows count={2} className="skeleton-reveal" />}
            <div role="presentation" className="flex flex-col gap-0.5">
              {group.results.map(renderResult)}
            </div>
          </div>
        )
      })}
    </div>
  )
}
