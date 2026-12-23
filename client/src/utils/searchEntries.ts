import type { IconDefinition } from '@fortawesome/free-solid-svg-icons'
import { faHouse, faPenToSquare, faPlus, faSeedling, faUser } from '@fortawesome/free-solid-svg-icons'

type PageEntry = { to: string; label: string; icon: IconDefinition }
type ActionEntry = { key: 'add-plant' | 'add-space'; label: string; icon: IconDefinition }

// What search offers besides records. A new page or action is added here; the
// main menu takes the names and addresses it shares from PAGES.
export const PAGES = {
  home: { to: '/', label: 'Home', icon: faHouse },
  journal: { to: '/journal', label: 'Journal', icon: faPenToSquare },
  findAPlant: { to: '/encyclopedia', label: 'Find a plant', icon: faSeedling },
  me: { to: '/me', label: 'Me', icon: faUser },
} satisfies Record<string, PageEntry>

export const SEARCH_PAGES: PageEntry[] = Object.values(PAGES)

export const SEARCH_ACTIONS: ActionEntry[] = [
  { key: 'add-plant', label: 'Add a plant', icon: faPlus },
  { key: 'add-space', label: 'Add a space', icon: faHouse },
]
