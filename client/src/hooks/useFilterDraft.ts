import { useState } from 'react'
import { emptyDraft, type FilterDraft, type FilterSchema } from '../utils/filterSchema'

// Local draft state for a filter panel — edits stay here until Apply
// commits them to the URL. Domain-agnostic: the schema says which axes
// exist, the consumer says which one it is editing.
//
// `schema` must be a stable reference (a module-level constant, like
// JOURNAL_FILTER_SCHEMA) — `reset` closes over it, so an inline array
// literal would give `reset` a new identity every render.
export function useFilterDraft(initialFilters: FilterDraft, schema: FilterSchema) {
  const [draft, setDraft] = useState<FilterDraft>(initialFilters)

  // Multi axes only — adds the value if absent, removes it if present.
  const toggleValue = (axisId: string, value: unknown) =>
    setDraft((current) => ({
      ...current,
      [axisId]: (current[axisId] as unknown[]).includes(value)
        ? (current[axisId] as unknown[]).filter((entry) => entry !== value)
        : [...(current[axisId] as unknown[]), value],
    }))

  // Bool axes and range bounds. Empty string normalises to null so a
  // cleared date input reads as "unset" rather than "".
  const setValue = (key: string, value: unknown) =>
    setDraft((current) => ({ ...current, [key]: value === '' ? null : value }))

  const reset = () => setDraft(emptyDraft(schema))

  return { draft, toggleValue, setValue, reset }
}
