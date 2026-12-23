import { faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { InputHTMLAttributes, RefObject } from 'react'
import { useId } from 'react'
import Action from '../ui/Action'
import Tooltip from '../ui/Tooltip'

// Anything else goes to the input, which is how a combobox sets its role.
export type SearchInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'id'> & {
  value: string
  onChange: (value: string) => void
  inputRef?: RefObject<HTMLInputElement | null>
}

export default function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  inputRef,
  className = '',
  ...kwargs
}: SearchInputProps) {
  const inputId = useId()

  // The clear button goes once the field is empty, and would take focus with it.
  function clear() {
    onChange('')
    document.getElementById(inputId)?.focus()
  }

  return (
    <div
      className={`flex items-center gap-2 transition-colors focus-within:ring-2 focus-within:ring-inset focus-within:ring-emerald h-9 px-3 bg-paper-deep rounded-full ${className}`}
    >
      <label htmlFor={inputId} className="flex-1 min-w-0 flex items-center gap-2 cursor-text">
        <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" className="shrink-0 w-3 h-3 text-emerald" />
        <span className="sr-only">{placeholder}</span>
        <input
          type="search"
          {...kwargs}
          id={inputId}
          ref={inputRef}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="flex-1 min-w-0 bg-transparent border-0 outline-none text-xs font-semibold text-ink placeholder:text-ink-soft"
        />
      </label>
      {value && (
        // biome-ignore lint/plugin: the short "Clear" tooltip differs from the accessible name, which says what is cleared; ActionIcon makes them one string
        <Action
          variant="unstyled"
          onClick={clear}
          aria-label="Clear search"
          className="relative group shrink-0 flex items-center justify-center w-5 h-5 rounded-full text-ink-softer hover:text-ink hover:bg-paper transition-colors before:absolute before:-inset-0.5 before:content-['']"
        >
          <FontAwesomeIcon icon={faXmark} className="w-2.5 h-2.5" />
          <Tooltip placement="top">Clear</Tooltip>
        </Action>
      )}
    </div>
  )
}
