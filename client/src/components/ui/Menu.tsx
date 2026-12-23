import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { faEllipsisVertical } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { Dispatch, KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject, SetStateAction } from 'react'
import { createContext, useContext, useEffect, useId, useRef, useState } from 'react'
import type { To } from 'react-router-dom'
import Action from './Action'
import ActionIcon, { type ActionIconScheme, type ActionIconSize } from './ActionIcon'
import Popover, { type PopoverPlacement } from './Popover'
import type { TooltipPlacement } from './Tooltip'

type MenuContextValue = {
  open: boolean
  setOpen: Dispatch<SetStateAction<boolean>>
  triggerRef: RefObject<HTMLButtonElement | null>
  panelRef: RefObject<HTMLDivElement | null>
  panelId: string
  label: string
}

const MenuContext = createContext<MenuContextValue | null>(null)

function useMenuContext(): MenuContextValue {
  const value = useContext(MenuContext)
  if (!value) throw new Error('Menu subcomponents must be inside <Menu>')
  return value
}

const ITEM_VARIANTS = {
  default: 'text-ink hover:bg-mint/50',
  danger: 'text-coral-deep hover:bg-coral/10',
} as const

type MenuItemVariant = keyof typeof ITEM_VARIANTS

export type MenuProps = {
  label: string
  children?: ReactNode
}

function Menu({ label, children }: MenuProps) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()

  const value = { open, setOpen, triggerRef, panelRef, panelId, label }

  return (
    <MenuContext.Provider value={value}>
      <div className="relative inline-flex">{children}</div>
    </MenuContext.Provider>
  )
}

export type MenuTriggerProps = {
  className?: string
  tooltipPlacement?: TooltipPlacement
  icon?: IconProp
  scheme?: ActionIconScheme
  size?: ActionIconSize
}

function Trigger({
  className = '',
  tooltipPlacement = 'bottom-end',
  icon = faEllipsisVertical,
  scheme = 'neutral',
  size = 'sm',
}: MenuTriggerProps) {
  const { open, setOpen, triggerRef, panelId, label } = useMenuContext()
  return (
    <ActionIcon
      ref={triggerRef}
      icon={icon}
      label={label}
      onClick={() => setOpen((current) => !current)}
      scheme={scheme}
      size={size}
      tooltip={!open}
      tooltipPlacement={tooltipPlacement}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={panelId}
      className={className}
    />
  )
}

export type MenuItemsProps = {
  placement?: PopoverPlacement
  className?: string
  children?: ReactNode
}

function Items({ placement = 'bottom-right', className = '', children }: MenuItemsProps) {
  const { open, setOpen, triggerRef, panelRef, panelId, label } = useMenuContext()

  // WAI-ARIA APG menu pattern — focus first menuitem on mount, then
  // ArrowDown/Up/Home/End cycle. Roving tabindex skipped: with 2-4 item
  // menus, all menuitems being Tabbable is acceptable.
  //
  // RAF defer so the panel (which Popover renders one re-render after
  // its layout effect computes the portal position) is in the DOM
  // before we query menuitems.
  useEffect(() => {
    if (!open) return
    let cleanup: (() => void) | null = null
    const frame = requestAnimationFrame(() => {
      const panel = panelRef.current
      if (!panel) return
      const items = () => Array.from(panel.querySelectorAll<HTMLElement>('[role="menuitem"]'))
      items()[0]?.focus()

      function handleKey(event: KeyboardEvent) {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        const list = items()
        if (list.length === 0) return
        // indexOf compares by reference — document.activeElement (Element |
        // null) not being in `list` still correctly falls through to -1
        // whether or not it's actually an HTMLElement, so this cast doesn't
        // change the runtime check, only satisfies indexOf's element type.
        const current = list.indexOf(document.activeElement as HTMLElement)
        let next: number
        if (event.key === 'ArrowDown') next = current === -1 ? 0 : (current + 1) % list.length
        else if (event.key === 'ArrowUp')
          next = current === -1 ? list.length - 1 : (current - 1 + list.length) % list.length
        else if (event.key === 'Home') next = 0
        else next = list.length - 1
        list[next].focus()
      }
      document.addEventListener('keydown', handleKey)
      cleanup = () => document.removeEventListener('keydown', handleKey)
    })

    return () => {
      cancelAnimationFrame(frame)
      cleanup?.()
    }
  }, [open, panelRef])

  // The arrow keys belong to the menu for as long as it is open, so it can't
  // stay open behind something that has taken focus, like a dialog.
  useEffect(() => {
    if (!open) return

    function closeWhenFocusLeaves(event: FocusEvent) {
      if (!(event.target instanceof Node)) return
      if (panelRef.current?.contains(event.target) || triggerRef.current?.contains(event.target)) return
      setOpen(false)
    }
    document.addEventListener('focusin', closeWhenFocusLeaves)
    return () => document.removeEventListener('focusin', closeWhenFocusLeaves)
  }, [open, setOpen, panelRef, triggerRef])

  function handleClose({ reason }: { reason?: 'outside' | 'escape' } = {}) {
    setOpen(false)
    if (reason === 'escape') triggerRef.current?.focus()
  }

  return (
    <Popover
      open={open}
      onClose={handleClose}
      anchorRef={triggerRef}
      panelRef={panelRef}
      id={panelId}
      role="menu"
      label={label}
      placement={placement}
      portal
      className={`min-w-[180px] ${className}`}
    >
      <ul className="list-none m-0 p-0 flex flex-col">{children}</ul>
    </Popover>
  )
}

type MenuItemBaseProps = {
  icon?: IconProp
  variant?: MenuItemVariant
  className?: string
  children?: ReactNode
}

type MenuButtonItemProps = MenuItemBaseProps & {
  onClick?: () => void
  to?: never
  current?: never
}

type MenuLinkItemProps = MenuItemBaseProps & {
  to: To
  current?: boolean
  onClick?: never
}

export type MenuItemProps = MenuButtonItemProps | MenuLinkItemProps

// A menuitem answers to Space as well as Enter; a link on its own only
// answers to Enter.
function clickOnSpace(event: ReactKeyboardEvent<HTMLAnchorElement>) {
  if (event.key !== ' ') return

  event.preventDefault()
  event.currentTarget.click()
}

function Item({ icon, onClick, to, current = false, variant = 'default', className = '', children }: MenuItemProps) {
  const { setOpen, triggerRef } = useMenuContext()
  const weight = current ? 'font-extrabold' : 'font-semibold'
  const itemClasses = `w-full flex items-center gap-2 py-[7px] px-[10px] rounded-md text-left text-sm ${weight} transition-colors ${ITEM_VARIANTS[variant]} ${className}`

  function handleButtonClick() {
    onClick?.()
    setOpen(false)
  }

  // Following a link to the page already open changes nothing, so focus has to
  // go somewhere. When the page does change, the layout moves it on from here.
  function handleLinkClick() {
    triggerRef.current?.focus()
    setOpen(false)
  }

  const body = (
    <>
      {icon && (
        <span aria-hidden="true" className="shrink-0 w-4 h-4 flex items-center justify-center">
          <FontAwesomeIcon icon={icon} className="w-3 h-3" />
        </span>
      )}
      <span className="truncate">{children}</span>
    </>
  )

  return (
    <li role="none" className="list-none">
      {to ? (
        <Action
          to={to}
          variant="unstyled"
          role="menuitem"
          aria-current={current ? 'page' : undefined}
          onClick={handleLinkClick}
          onKeyDown={clickOnSpace}
          className={itemClasses}
        >
          {body}
        </Action>
      ) : (
        <Action variant="unstyled" role="menuitem" onClick={handleButtonClick} className={itemClasses}>
          {body}
        </Action>
      )}
    </li>
  )
}

function Divider() {
  return (
    <li role="presentation" className="list-none">
      <hr className="my-1 border-0 border-t border-paper-edge" />
    </li>
  )
}

export default Object.assign(Menu, { Trigger, Items, Item, Divider })
