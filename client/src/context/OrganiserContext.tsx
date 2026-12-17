import { createContext, type ReactNode, useState } from 'react'

type OrganiserContextValue = {
  open: boolean
  openDrawer: () => void
  closeDrawer: () => void
}

export const OrganiserContext = createContext<OrganiserContextValue | null>(null)

export function OrganiserProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)

  const openDrawer = () => setOpen(true)
  const closeDrawer = () => setOpen(false)

  const value = { open, openDrawer, closeDrawer }

  return <OrganiserContext.Provider value={value}>{children}</OrganiserContext.Provider>
}
