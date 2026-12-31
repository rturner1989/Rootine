import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useSearchDialog } from '../../hooks/useSearchDialog'
import { searchShortcut } from '../../utils/keyboardShortcut'
import Action from '../ui/Action'

export default function SearchButton() {
  const { open } = useSearchDialog()
  const { label, ariaKeyShortcuts } = searchShortcut()

  return (
    <Action onClick={open} aria-haspopup="dialog" aria-keyshortcuts={ariaKeyShortcuts} className="w-full min-w-0">
      <FontAwesomeIcon icon={faMagnifyingGlass} className="shrink-0 w-3 h-3 text-ink-soft" />
      <span className="flex-1 min-w-0 truncate text-left font-semibold text-ink-soft">
        Search plants, rooms, species…
      </span>
      <span
        aria-hidden="true"
        className="shrink-0 px-1.5 py-px rounded-sm bg-paper-deep font-sans text-[10px] font-bold text-ink-soft"
      >
        {label}
      </span>
    </Action>
  )
}
