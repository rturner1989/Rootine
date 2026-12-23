import { faBars } from '@fortawesome/free-solid-svg-icons'
import { matchPath, useLocation } from 'react-router-dom'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../hooks/useAuth'
import { useUpdateProfile } from '../../hooks/useProfile'
import { useSignOut } from '../../hooks/useSignOut'
import type { HomeView } from '../../types/user'
import { PAGES } from '../../utils/searchEntries'
import Menu from '../ui/Menu'

const MENU_PAGES = [PAGES.home, PAGES.findAPlant, PAGES.me]

// Home shows the simple view whichever is saved until the house is built, so
// the toast says what the choice did.
const SAVED_COPY: Record<HomeView, string> = {
  house: "Saved. Home will open as the house once it's ready.",
  simple: 'Saved. Home will open as the simple view.',
}

// A page covers everything under its address, except Home: every address is
// under `/`.
function isCurrentPage(to: string, pathname: string): boolean {
  return matchPath({ path: to, end: to === '/' }, pathname) !== null
}

export default function MainMenu() {
  const { pathname } = useLocation()
  const signOut = useSignOut()
  const toast = useToast()
  const { user } = useAuth()
  const updateProfile = useUpdateProfile()
  const otherView: HomeView = user?.home_view === 'simple' ? 'house' : 'simple'

  async function switchHomeView() {
    try {
      await updateProfile.mutateAsync({ home_view: otherView })
      toast.success(SAVED_COPY[otherView])
    } catch {
      toast.error("Couldn't switch the view")
    }
  }

  return (
    <Menu label="Menu">
      <Menu.Trigger icon={faBars} scheme="paper" size="md" tooltipPlacement="bottom" />
      <Menu.Items placement="bottom-left" className="w-[230px]">
        {MENU_PAGES.map(({ to, label }) => (
          <Menu.Item key={to} to={to} current={isCurrentPage(to, pathname)} className="min-h-10">
            {label}
          </Menu.Item>
        ))}
        <Menu.Item onClick={switchHomeView} className="min-h-10">
          Switch to {otherView} view
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item variant="danger" onClick={signOut} className="min-h-10">
          Log out
        </Menu.Item>
      </Menu.Items>
    </Menu>
  )
}
