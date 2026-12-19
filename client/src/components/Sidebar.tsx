import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import {
  faAnglesLeft,
  faAnglesRight,
  faArrowRightFromBracket,
  faBook,
  faHouse,
  faMagnifyingGlass,
  faPenToSquare,
  faSun,
  faUser,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { motion, useReducedMotionConfig, type Variants } from 'motion/react'
import { type KeyboardEvent, type RefObject, useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useSearch, useSearchActions } from '../hooks/useSearch'
import { useSignOut } from '../hooks/useSignOut'
import type { User } from '../types/user'
import { DURATION, TRANSITION } from '../utils/motion'
import Logo from './Logo'
import NotificationsTrigger from './notifications/NotificationsTrigger'
import OrganiserTrigger from './organiser/OrganiserTrigger'
import SearchInput from './search/SearchInput'
import Action from './ui/Action'
import ActionIcon from './ui/ActionIcon'
import Avatar from './ui/Avatar'
import Popover from './ui/Popover'
import Tooltip from './ui/Tooltip'

type NavItem = {
  to: string
  label: string
  icon: IconProp
  end?: boolean
}

const navItems: NavItem[] = [
  { to: '/', label: 'Today', icon: faSun, end: true },
  { to: '/house', label: 'House', icon: faHouse },
  { to: '/journal', label: 'Journal', icon: faPenToSquare },
  { to: '/encyclopedia', label: 'Encyclopedia', icon: faBook },
  { to: '/me', label: 'Me', icon: faUser },
]

const revealVariants: Variants = {
  hidden: { x: -260 },
  visible: {
    x: 0,
    transition: { ...TRANSITION.expressive, when: 'beforeChildren', staggerChildren: 0.08 },
  },
}

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: TRANSITION.large },
}

const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform)
const SHORTCUT_LABEL = isMac ? '⌘K' : 'Ctrl+K'

// Which body shows is CSS, so the rail can take over below 1200px without
// a resize listener. A collapsed sidebar is the rail at every width; the
// full body only exists when the user hasn't collapsed it.
//   aside  width of the column, which animates; each body keeps its own
//          fixed width and the aside clips it, so nothing reflows mid-slide
//   full   the labelled sidebar, from 1200px
//   rail   the 64px icon column, below 1200px
const LAYOUT = {
  expanded: { aside: 'w-16 desktop:w-[260px]', full: 'hidden desktop:flex', rail: 'flex desktop:hidden' },
  collapsed: { aside: 'w-16', full: 'hidden', rail: 'flex' },
} as const

function UserAvatar({ user }: { user: User }) {
  return (
    <Avatar
      src={user.avatar_url ?? undefined}
      fallback={<span className="text-emerald font-bold">{user.name?.[0]?.toUpperCase() ?? '?'}</span>}
      size="sm"
      shape="circle"
    />
  )
}

function NavLinkFull({ to, label, icon, end = false }: NavItem) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex items-center gap-3 py-[7px] px-[10px] rounded-md text-sm font-semibold mx-3 transition-colors ${
          isActive ? 'bg-mint text-forest font-bold' : 'text-ink-soft hover:bg-mint/50'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`w-[22px] h-[22px] rounded-full flex items-center justify-center text-[12px] shrink-0 ${
              isActive ? 'bg-emerald text-paper' : 'text-ink-softer'
            }`}
          >
            <FontAwesomeIcon icon={icon} className="w-3 h-3" />
          </span>
          <span className="flex-1">{label}</span>
        </>
      )}
    </NavLink>
  )
}

function NavLinkRail({ to, label, icon, end = false }: NavItem) {
  return (
    <NavLink
      to={to}
      end={end}
      aria-label={label}
      className={({ isActive }) =>
        `group relative w-11 h-11 rounded-md flex items-center justify-center transition-colors ${
          isActive ? 'bg-mint text-forest' : 'text-ink-softer hover:bg-mint/50'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`w-[22px] h-[22px] rounded-full flex items-center justify-center ${
              isActive ? 'bg-emerald text-paper' : ''
            }`}
          >
            <FontAwesomeIcon icon={icon} className="w-3 h-3" />
          </span>
          <Tooltip placement="right">{label}</Tooltip>
        </>
      )}
    </NavLink>
  )
}

type UserCardProps = {
  user: User | null
  onLogout: () => void
}

function UserCard({ user, onLogout }: UserCardProps) {
  if (!user) return null

  return (
    <div className="px-3 pb-4 pt-3 border-t border-paper-edge">
      <div className="flex items-center gap-2">
        <Action
          to="/me"
          variant="unstyled"
          aria-label="View profile"
          className="flex items-center gap-2 flex-1 min-w-0 p-1 rounded-md hover:bg-mint/50 transition-colors"
        >
          <UserAvatar user={user} />
          <div className="flex-1 min-w-0 text-left">
            <p className="text-sm font-bold text-ink truncate">{user.name}</p>
            <p className="text-xs text-ink-softer truncate">{user.email}</p>
          </div>
        </Action>
        <ActionIcon icon={faArrowRightFromBracket} label="Log out" onClick={onLogout} scheme="ghost-danger" />
      </div>
    </div>
  )
}

type FullBodyProps = {
  user: User | null
  onLogout: () => void
  onCollapse: () => void
  collapseRef: RefObject<HTMLButtonElement | null>
  inputRef: RefObject<HTMLInputElement | null>
}

function FullBody({ user, onLogout, onCollapse, collapseRef, inputRef }: FullBodyProps) {
  const search = useSearch()

  return (
    <>
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-4">
        <Logo to="/" size="sm" />
        <div className="flex items-center gap-1.5">
          <OrganiserTrigger />
          <NotificationsTrigger />
        </div>
      </div>

      <SearchInput
        value={search.isActive ? search.query : ''}
        onChange={search.setQuery}
        onClear={search.clearAll}
        hasFilterToClear={search.hasFilterToClear}
        placeholder={search.isActive ? search.placeholder : 'Search… (coming soon)'}
        disabled={!search.isActive}
        shortcutHint={SHORTCUT_LABEL}
        inputRef={inputRef}
        className="mx-3"
      />

      <nav aria-label="Primary" className="flex flex-col gap-0.5 mt-3">
        {navItems.map((item) => (
          <motion.div key={item.to} variants={itemVariants}>
            <NavLinkFull {...item} />
          </motion.div>
        ))}
      </nav>

      <div className="flex-1" />

      <div className="flex justify-end px-3 pb-2">
        <ActionIcon
          ref={collapseRef}
          icon={faAnglesLeft}
          label="Collapse sidebar"
          onClick={onCollapse}
          scheme="ghost"
          tooltipPlacement="right"
        />
      </div>

      <UserCard user={user} onLogout={onLogout} />
    </>
  )
}

type RailSearchProps = {
  open: boolean
  onOpen: () => void
  onClose: () => void
  anchorRef: RefObject<HTMLButtonElement | null>
  inputRef: RefObject<HTMLInputElement | null>
}

// jsdom has no checkVisibility; treat what it renders as on screen.
function isOnScreen(element: HTMLElement): boolean {
  return element.checkVisibility?.() ?? true
}

// Escape closes the popover (Popover listens on document), but on a
// type="search" field the browser would also clear the query and drop the
// page's filter. Preventing the default keeps the query.
function keepQueryOnEscape(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key === 'Escape') event.preventDefault()
}

// The ring that marks a live query is colour, so the name says it too.
function railSearchLabel(isActive: boolean, query: string): string {
  if (!isActive) return 'Search (coming soon)'
  if (query) return `Search (${SHORTCUT_LABEL}), filtering by “${query}”`
  return `Search (${SHORTCUT_LABEL})`
}

// The rail has no room for a field, so its magnifier opens one in a popover.
// The page still filters in place, as it does under the full sidebar's input.
function RailSearch({ open, onOpen, onClose, anchorRef, inputRef }: RailSearchProps) {
  const search = useSearch()
  const hasQuery = search.isActive && search.query.length > 0
  const label = railSearchLabel(search.isActive, search.query)

  return (
    <>
      <ActionIcon
        ref={anchorRef}
        icon={faMagnifyingGlass}
        label={label}
        onClick={onOpen}
        disabled={!search.isActive}
        aria-expanded={open}
        aria-haspopup="dialog"
        scheme="paper"
        size="md"
        tooltipPlacement="right"
        className={hasQuery ? 'ring-2 ring-inset ring-emerald/40' : ''}
      />
      <Popover
        open={open}
        onClose={onClose}
        anchorRef={anchorRef}
        modal
        portal
        autoFocus
        label="Search"
        placement="bottom-left"
        className="w-72"
      >
        <SearchInput
          value={search.query}
          onChange={search.setQuery}
          onClear={search.clearAll}
          hasFilterToClear={search.hasFilterToClear}
          placeholder={search.placeholder}
          inputRef={inputRef}
          onKeyDown={keepQueryOnEscape}
        />
      </Popover>
    </>
  )
}

type RailBodyProps = {
  user: User | null
  onLogout: () => void
  onExpand: () => void
  expandRef: RefObject<HTMLButtonElement | null>
  searchOpen: boolean
  onSearchOpen: () => void
  onSearchClose: () => void
  searchAnchorRef: RefObject<HTMLButtonElement | null>
  searchInputRef: RefObject<HTMLInputElement | null>
}

// Expand only shows from 1200px: below that the rail is the only layout
// that fits, so there is nothing to expand into.
function RailBody({
  user,
  onLogout,
  onExpand,
  expandRef,
  searchOpen,
  onSearchOpen,
  onSearchClose,
  searchAnchorRef,
  searchInputRef,
}: RailBodyProps) {
  return (
    <>
      <div className="pt-4 pb-2 flex justify-center">
        <Logo to="/" size="sm" markOnly />
      </div>

      <div className="flex flex-col items-center gap-2 pb-3">
        <RailSearch
          open={searchOpen}
          onOpen={onSearchOpen}
          onClose={onSearchClose}
          anchorRef={searchAnchorRef}
          inputRef={searchInputRef}
        />
        <OrganiserTrigger size="lg" tooltipPlacement="right" />
        <NotificationsTrigger size="lg" tooltipPlacement="right" />
      </div>

      <nav aria-label="Primary" className="flex flex-col items-center gap-1 w-full border-t border-paper-edge pt-3">
        {navItems.map((item) => (
          <motion.div key={item.to} variants={itemVariants}>
            <NavLinkRail {...item} />
          </motion.div>
        ))}
      </nav>

      <div className="flex-1" />

      <div className="hidden desktop:flex justify-center pb-2">
        <ActionIcon
          ref={expandRef}
          icon={faAnglesRight}
          label="Expand sidebar"
          onClick={onExpand}
          scheme="ghost"
          tooltipPlacement="right"
        />
      </div>

      {user && (
        <div className="pb-4 flex flex-col items-center gap-1 border-t border-paper-edge pt-3">
          <Action
            to="/me"
            variant="unstyled"
            aria-label="View profile"
            className="relative group w-11 h-11 rounded-full flex items-center justify-center hover:ring-2 hover:ring-mint transition-shadow"
          >
            <UserAvatar user={user} />
            <Tooltip placement="right">Profile</Tooltip>
          </Action>
          <ActionIcon
            icon={faArrowRightFromBracket}
            label="Log out"
            onClick={onLogout}
            scheme="ghost-danger"
            tooltipPlacement="right"
          />
        </div>
      )}
    </>
  )
}

export type SidebarProps = {
  isFirstRun?: boolean
  collapsed?: boolean
  onCollapsedChange?: (collapsed: boolean) => void
}

export default function Sidebar({ isFirstRun = false, collapsed = false, onCollapsedChange }: SidebarProps) {
  const { user } = useAuth()
  const signOut = useSignOut()
  const { isActive: searchActive, focusSearchRef } = useSearchActions()
  const reduceMotion = useReducedMotionConfig()
  const shouldAnimateReveal = isFirstRun && !reduceMotion
  const fullInputRef = useRef<HTMLInputElement>(null)
  const railInputRef = useRef<HTMLInputElement>(null)
  const railAnchorRef = useRef<HTMLButtonElement>(null)
  const { pathname } = useLocation()
  // Keyed to the page it was opened on, and dropped as soon as the page
  // changes, so Back and Forward never bring it back on their own.
  const [railSearchPath, setRailSearchPath] = useState<string | null>(null)
  if (railSearchPath !== null && railSearchPath !== pathname) setRailSearchPath(null)
  const railSearchOpen = railSearchPath === pathname && searchActive
  const layout = collapsed ? LAYOUT.collapsed : LAYOUT.expanded
  const asideRef = useRef<HTMLElement>(null)
  const collapseRef = useRef<HTMLButtonElement>(null)
  const expandRef = useRef<HTMLButtonElement>(null)
  const toggledByUserRef = useRef(false)

  function changeCollapsed(next: boolean) {
    toggledByUserRef.current = true
    onCollapsedChange?.(next)
  }

  // The toggle that was pressed unmounts or hides with the body it lived
  // in, so focus follows to its counterpart instead of falling to <body>.
  // Expanding waits for the width to finish: until then the collapse toggle
  // sits clipped at the far edge, and its focus tooltip would float beside a
  // button nobody can see. The timer covers a transitionend that never fires.
  useEffect(() => {
    if (!toggledByUserRef.current) return

    toggledByUserRef.current = false
    if (collapsed || reduceMotion) {
      const counterpart = collapsed ? expandRef.current : collapseRef.current
      counterpart?.focus()
      return
    }

    const aside = asideRef.current
    const focusCollapse = () => collapseRef.current?.focus()
    const fallback = setTimeout(focusCollapse, DURATION.large * 1000 + 100)
    function focusWhenWidthSettles(event: TransitionEvent) {
      if (event.target !== aside || event.propertyName !== 'width') return

      clearTimeout(fallback)
      focusCollapse()
    }
    aside?.addEventListener('transitionend', focusWhenWidthSettles)
    return () => {
      clearTimeout(fallback)
      aside?.removeEventListener('transitionend', focusWhenWidthSettles)
    }
  }, [collapsed, reduceMotion])

  // ⌘K lands on whichever search field is on screen; CSS decides which
  // body shows, so ask the browser. It never reaches past an open dialog or
  // drawer, whose focus trap owns the keyboard.
  useEffect(() => {
    focusSearchRef.current = () => {
      const railInput = railInputRef.current
      if (railInput) {
        railInput.focus()
        return
      }
      if (document.querySelector('[aria-modal="true"]')) return

      const fullInput = fullInputRef.current
      if (fullInput && !fullInput.disabled && isOnScreen(fullInput)) {
        fullInput.focus()
        return
      }
      const railAnchor = railAnchorRef.current
      if (railAnchor && !railAnchor.disabled && isOnScreen(railAnchor)) setRailSearchPath(pathname)
    }
    return () => {
      focusSearchRef.current = null
    }
  }, [focusSearchRef, pathname])

  return (
    <motion.aside
      ref={asideRef}
      aria-label="Sidebar"
      className={`${layout.aside} relative z-40 shrink-0 flex flex-col h-dvh overflow-x-clip bg-paper shadow-warm-md border-r border-paper-edge/50 transition-[width] duration-large ease-enter motion-reduce:transition-none`}
      variants={revealVariants}
      initial={shouldAnimateReveal ? 'hidden' : false}
      animate={shouldAnimateReveal ? 'visible' : false}
    >
      {!collapsed && (
        <div className={`${layout.full} w-[260px] flex-col flex-1 min-h-0`}>
          <FullBody
            user={user}
            onLogout={signOut}
            onCollapse={() => changeCollapsed(true)}
            collapseRef={collapseRef}
            inputRef={fullInputRef}
          />
        </div>
      )}
      <div className={`${layout.rail} w-16 flex-col flex-1 min-h-0 items-center`}>
        <RailBody
          user={user}
          onLogout={signOut}
          onExpand={() => changeCollapsed(false)}
          expandRef={expandRef}
          searchOpen={railSearchOpen}
          onSearchOpen={() => setRailSearchPath(pathname)}
          onSearchClose={() => setRailSearchPath(null)}
          searchAnchorRef={railAnchorRef}
          searchInputRef={railInputRef}
        />
      </div>
    </motion.aside>
  )
}
