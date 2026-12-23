import type { KeyboardEvent, RefObject } from 'react'
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { useSearchDialog } from '../../hooks/useSearchDialog'
import { type SearchResult, useSearchGroups } from '../../hooks/useSearchGroups'
import { pluralize } from '../../utils/pluralize'
import SearchInput from '../form/SearchInput'
import Card from '../ui/Card'
import Dialog from '../ui/Dialog'
import Results, { optionId } from './Results'

const TITLE = 'Search everything'

type PanelProps = {
  inputRef: RefObject<HTMLInputElement | null>
}

// Enter also confirms a word in an input method editor. Safari has ended the
// composition by then, and only the old key code still says so.
function isComposing({ nativeEvent }: KeyboardEvent): boolean {
  return nativeEvent.isComposing || nativeEvent.keyCode === 229
}

// A combobox: focus stays in the field, and the highlight is a result's id, so
// it holds to its row when others arrive above it.
function Panel({ inputRef }: PanelProps) {
  const { isOpen, close } = useSearchDialog()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [highlightedId, setHighlightedId] = useState<string | null>(null)
  const [isEnterWaiting, setIsEnterWaiting] = useState(false)
  const groups = useSearchGroups(query)
  const results = groups.flatMap((group) => group.results)
  const highlightedIndex = results.findIndex((result) => result.id === highlightedId)
  const highlighted = results[highlightedIndex]
  // What Enter opens when no row is highlighted.
  const found = results.filter((result) => !result.isRetry)
  const bestResult = found[0] ?? results[0]
  const topGroup = groups.find((group) => group.isLoading || group.results.some((result) => !result.isRetry))
  const isTopLoading = topGroup?.isLoading ?? false
  const isLoading = groups.some((group) => group.isLoading)

  function changeQuery(nextQuery: string) {
    setQuery(nextQuery)
    setHighlightedId(null)
    setIsEnterWaiting(false)
  }

  function highlight(index: number) {
    const result = results[index]
    if (!result) return

    setHighlightedId(result.id)
    setIsEnterWaiting(false)
    document.getElementById(optionId(listId, result.id))?.scrollIntoView({ block: 'nearest' })
  }

  function choose(result: SearchResult) {
    if (!result.isRetry) close()
    result.choose()
  }

  // Enter pressed before the top group has answered waits for it: until then
  // the first row is whatever sits below, not the best match.
  const openAwaitedResult = useEffectEvent(() => {
    setIsEnterWaiting(false)
    if (isOpen && bestResult && !bestResult.isRetry) choose(bestResult)
  })

  useEffect(() => {
    if (isEnterWaiting && !isTopLoading) openAwaitedResult()
  }, [isEnterWaiting, isTopLoading])

  function openOnEnter() {
    if (highlighted) {
      choose(highlighted)
      return
    }
    if (!query.trim()) return

    if (isTopLoading) setIsEnterWaiting(true)
    else if (bestResult) choose(bestResult)
  }

  const keyActions: Partial<Record<string, () => void>> = {
    ArrowDown: () => highlight(highlightedIndex + 1),
    ArrowUp: () => highlight(highlightedIndex - 1),
    Enter: openOnEnter,
  }

  // Any other key is typing, and has to reach the field.
  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const runKeyAction = keyActions[event.key]
    if (!runKeyAction || isComposing(event)) return

    event.preventDefault()
    runKeyAction()
  }

  return (
    <>
      <Card.Header divider={false} className="pr-8">
        <p className="text-lg font-extrabold text-ink">{TITLE}</p>
      </Card.Header>
      <SearchInput
        inputRef={inputRef}
        value={query}
        onChange={changeQuery}
        onKeyDown={handleKeyDown}
        placeholder="Plants, rooms, species, actions…"
        type="text"
        role="combobox"
        aria-expanded={groups.length > 0}
        aria-controls={groups.length > 0 ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={highlighted ? optionId(listId, highlighted.id) : undefined}
        autoComplete="off"
        spellCheck={false}
        className="shrink-0"
      />
      <p role="status" className="sr-only">
        {isLoading ? 'Searching…' : pluralize(found.length, 'result')}
      </p>
      <Card.Body className="scroll-fade-end min-h-[260px] max-h-[min(70vh,calc(100dvh-13rem))]">
        {groups.length > 0 ? (
          <Results id={listId} groups={groups} highlightedId={highlighted?.id ?? null} onChoose={choose} />
        ) : (
          <p className="px-4 py-8 text-center text-sm text-ink-soft">Nothing matches “{query.trim()}”.</p>
        )}
      </Card.Body>
    </>
  )
}

export default function SearchDialog() {
  const { isOpen, openKey, close } = useSearchDialog()
  const inputRef = useRef<HTMLInputElement>(null)

  // Dialog focuses its own card on open. Effects run child first, so this one
  // has to sit out here to come after it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: openKey marks a fresh panel, whose field needs focus again
  useEffect(() => {
    if (isOpen) inputRef.current?.focus()
  }, [isOpen, openKey])

  return (
    <Dialog open={isOpen} onClose={close} title={TITLE}>
      <Panel key={openKey} inputRef={inputRef} />
    </Dialog>
  )
}
