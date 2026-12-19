import { faFilter } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
// biome-ignore lint/style/noRestrictedImports: useFilterDraft is schema-driven, not domain-aware; hooks/ owns every hook
import { useFilterDraft } from '../../hooks/useFilterDraft'
import { countActive, type FilterDraft, type FilterSchema } from '../../utils/filterSchema'
import Action from './Action'
import Popover, { type PopoverSurface } from './Popover'

type FilterForm = ReturnType<typeof useFilterDraft>
type FilterCloseInfo = { reason?: 'outside' | 'escape' }

// Reset (left) + Cancel / Apply (right) — the action trio shared by both
// panel chromes.
type FilterActionsProps = {
  onReset: () => void
  onCancel: () => void
  onApply: () => void
}

function FilterActions({ onReset, onCancel, onApply }: FilterActionsProps) {
  return (
    <>
      <Action
        variant="unstyled"
        type="button"
        onClick={onReset}
        className="text-[11px] font-bold text-ink-softer hover:text-coral-deep"
      >
        Reset
      </Action>
      <div className="flex gap-2">
        <Action type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Action>
        <Action type="button" variant="primary" onClick={onApply}>
          Apply
        </Action>
      </div>
    </>
  )
}

type FilterPanelProps = {
  schema: FilterSchema
  filters: FilterDraft
  renderFields: (form: FilterForm) => ReactNode
  onApply: (draft: FilterDraft) => void
  onClose: (info?: FilterCloseInfo) => void
}

// Owns the draft, so it resets each time the popover mounts the panel.
function FilterPanel({ schema, filters, renderFields, onApply, onClose }: FilterPanelProps) {
  const form = useFilterDraft(filters, schema)
  const fields = renderFields(form)
  const actions = <FilterActions onReset={form.reset} onCancel={onClose} onApply={() => onApply(form.draft)} />

  return (
    <>
      {fields}
      <div className="flex justify-between items-center mt-4 pt-3 border-t border-paper-edge">{actions}</div>
    </>
  )
}

export type FilterControlProps = {
  schema: FilterSchema
  filters: FilterDraft
  hiddenAxisIds?: string[]
  title: string
  onApply: (draft: FilterDraft) => void
  renderFields: (form: FilterForm) => ReactNode
  surface?: PopoverSurface
  children?: ReactNode
}

// Generic filter chrome: trigger pill with active count, a chip-row slot,
// and a popover panel that edits a draft and
// hands it back on Apply. Domain code supplies the schema, the fields and
// the chip row; this owns none of that vocabulary.
export default function FilterControl({
  schema,
  filters,
  hiddenAxisIds = [],
  title,
  onApply,
  renderFields,
  surface = 'glass',
  children,
}: FilterControlProps) {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const activeCount = countActive(filters, schema, hiddenAxisIds)
  const buttonClass = activeCount > 0 ? 'bg-mint text-emerald' : 'bg-paper-deep text-ink-soft hover:bg-paper-edge'

  function commitDraft(draft: FilterDraft) {
    onApply(draft)
    setOpen(false)
  }

  function handleClose({ reason }: FilterCloseInfo = {}) {
    setOpen(false)
    if (reason === 'escape') buttonRef.current?.focus()
  }

  return (
    <div className="relative flex items-center gap-2 flex-wrap">
      <Action
        ref={buttonRef}
        variant="unstyled"
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={activeCount > 0 ? `Filters, ${activeCount} active` : 'Filters'}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-colors duration-300 ease-out ${buttonClass}`}
      >
        <FontAwesomeIcon icon={faFilter} className="w-3 h-3" aria-hidden="true" />
        Filters
        {activeCount > 0 && (
          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold bg-emerald text-paper">
            {activeCount}
          </span>
        )}
      </Action>

      {children}

      <Popover
        open={open}
        onClose={handleClose}
        anchorRef={buttonRef}
        role="dialog"
        label={title}
        placement="bottom-left"
        surface={surface}
        autoFocus
        modal
        className="w-[340px] max-w-[calc(100vw-1.5rem)] p-4"
      >
        <FilterPanel
          schema={schema}
          filters={filters}
          renderFields={renderFields}
          onApply={commitDraft}
          onClose={handleClose}
        />
      </Popover>
    </div>
  )
}
