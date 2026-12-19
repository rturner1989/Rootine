import { faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { KeyboardEventHandler, RefObject } from 'react'
import { useId } from 'react'
import Action from '../ui/Action'
import Tooltip from '../ui/Tooltip'

export type SearchInputProps = {
  value: string
  onChange: (value: string) => void
  onClear?: () => void
  hasFilterToClear?: boolean
  placeholder?: string
  inputRef?: RefObject<HTMLInputElement | null>
  disabled?: boolean
  shortcutHint?: string
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>
  className?: string
}

export default function SearchInput({
  value,
  onChange,
  onClear,
  hasFilterToClear = false,
  placeholder = 'Search…',
  inputRef,
  disabled = false,
  shortcutHint,
  onKeyDown,
  className = '',
}: SearchInputProps) {
  const inputId = useId()
  const showClear = !disabled && (Boolean(value) || hasFilterToClear)

  function handleClear() {
    if (onClear) onClear()
    else onChange('')
  }

  return (
    <div
      className={`flex items-center gap-2 transition-colors focus-within:ring-2 focus-within:ring-inset focus-within:ring-emerald/40 h-9 px-3 bg-paper-deep rounded-full ${className}`}
    >
      <label htmlFor={inputId} className="flex-1 min-w-0 flex items-center gap-2 cursor-text">
        <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" className="shrink-0 w-3 h-3 text-emerald" />
        <span className="sr-only">{placeholder}</span>
        <input
          id={inputId}
          ref={inputRef}
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          className="flex-1 min-w-0 bg-transparent border-0 outline-none text-xs font-semibold text-ink placeholder:text-ink-soft disabled:cursor-not-allowed"
        />
      </label>
      {showClear ? (
        // biome-ignore lint/plugin: the short "Clear" tooltip differs from the accessible name, which says what is cleared; ActionIcon makes them one string
        <Action
          variant="unstyled"
          onClick={handleClear}
          aria-label={hasFilterToClear ? 'Clear search and filter' : 'Clear search'}
          className="relative group shrink-0 flex items-center justify-center w-5 h-5 rounded-full text-ink-softer hover:text-ink hover:bg-paper before:absolute before:-inset-0.5 before:content-['']"
        >
          <FontAwesomeIcon icon={faXmark} className="w-2.5 h-2.5" />
          <Tooltip placement="top">Clear</Tooltip>
        </Action>
      ) : (
        shortcutHint && (
          <span
            aria-hidden="true"
            className="shrink-0 px-[5px] py-[1px] rounded-sm border border-paper-edge bg-paper text-[9px] text-ink-soft font-mono"
          >
            {shortcutHint}
          </span>
        )
      )}
    </div>
  )
}
