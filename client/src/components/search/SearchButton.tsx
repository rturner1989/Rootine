import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useSearchDialog } from '../../hooks/useSearchDialog'
import { searchShortcut } from '../../utils/keyboardShortcut'
import Action from '../ui/Action'

export default function SearchButton() {
  const { open } = useSearchDialog()
  const { label, ariaKeyShortcuts } = searchShortcut()

  return (
    <Action
      variant="flat"
      onClick={open}
      aria-haspopup="dialog"
      aria-keyshortcuts={ariaKeyShortcuts}
      className="w-full min-w-0 !px-3.5 !font-semibold !text-ink-soft"
    >
      <FontAwesomeIcon icon={faMagnifyingGlass} className="shrink-0 w-3 h-3" />
      <span className="flex-1 min-w-0 truncate text-left">Search plants, rooms, species…</span>
      <span
        aria-hidden="true"
        className="shrink-0 px-1.5 py-px rounded-sm bg-paper-deep font-sans text-[10px] font-bold"
      >
        {label}
      </span>
    </Action>
  )
}
