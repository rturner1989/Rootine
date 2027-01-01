import { faBars } from '@fortawesome/free-solid-svg-icons'
import { matchPath, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../hooks/useAuth'
import { useUpdateProfile } from '../../hooks/useProfile'
import { useSignOut } from '../../hooks/useSignOut'
import { useVisit } from '../../hooks/useVisit'
import type { HomeView } from '../../types/user'
import { withoutPlace } from '../../utils/home/view'
import { canDrawHouse } from '../../utils/house/canDraw'
import { PAGES } from '../../utils/searchEntries'
import Menu from '../ui/Menu'

const MENU_PAGES = [PAGES.home, PAGES.findAPlant, PAGES.me]

// The house is only promised where it can be drawn, asked as the switch is
// pressed: on the simple view nothing has needed to find out before.
function savedCopy(saved: HomeView, hasFailed: boolean): string {
  if (saved === 'simple') return 'Saved. Home will open as the simple view.'
  if (hasFailed || !canDrawHouse()) return 'Saved. The house will open when it can be drawn.'

  return 'Saved. Home will open as the house.'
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
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { houseFailure, tryHouse } = useVisit()
  const { user } = useAuth()
  const updateProfile = useUpdateProfile()
  const otherView: HomeView = user?.home_view === 'simple' ? 'house' : 'simple'

  async function switchHomeView() {
    // The other view starts fresh. Left in the address, an ask for the list would
    // keep the list up once the house is saved, and a room would open unasked.
    // The other way it goes once saved, or the room would close on its way out.
    const namesPlace = pathname === '/' && (searchParams.has('view') || searchParams.has('space_id'))
    const startFresh = () => {
      if (namesPlace) setSearchParams(withoutPlace(searchParams), { replace: true })
    }
    const finish = () => {
      if (otherView === 'simple') startFresh()
      toast.success(savedCopy(otherView, houseFailure !== null))
    }
    if (otherView === 'house') startFresh()
    try {
      await updateProfile.mutateAsync({ home_view: otherView })
      finish()
    } catch {
      toast.error("Couldn't switch the view")
    }
  }

  function tryHouseAgain() {
    if (pathname !== '/') navigate('/')
    tryHouse()
  }

  return (
    <Menu label="Menu">
      <Menu.Trigger icon={faBars} size="md" tooltipPlacement="bottom" />
      <Menu.Items placement="bottom-left" className="w-[230px]">
        {MENU_PAGES.map(({ to, label }) => (
          <Menu.Item key={to} to={to} current={isCurrentPage(to, pathname)} className="min-h-10">
            {label}
          </Menu.Item>
        ))}
        <Menu.Item onClick={switchHomeView} className="min-h-10">
          Switch to {otherView} view
        </Menu.Item>
        {houseFailure && otherView === 'simple' && (
          <Menu.Item onClick={tryHouseAgain} className="min-h-10">
            Try the house again
          </Menu.Item>
        )}
        <Menu.Divider />
        <Menu.Item variant="danger" onClick={signOut} className="min-h-10">
          Log out
        </Menu.Item>
      </Menu.Items>
    </Menu>
  )
}
