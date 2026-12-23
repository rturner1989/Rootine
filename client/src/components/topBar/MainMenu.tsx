import { faBars } from '@fortawesome/free-solid-svg-icons'
import { matchPath, useLocation } from 'react-router-dom'
import { useSignOut } from '../../hooks/useSignOut'
import Menu from '../ui/Menu'

const PAGES = [
  { to: '/', label: 'Home' },
  { to: '/house', label: 'House' },
  { to: '/encyclopedia', label: 'Find a plant' },
  { to: '/me', label: 'Me' },
]

// A page covers everything under its address, except Home: every address is
// under `/`.
function isCurrentPage(to: string, pathname: string): boolean {
  return matchPath({ path: to, end: to === '/' }, pathname) !== null
}

export default function MainMenu() {
  const { pathname } = useLocation()
  const signOut = useSignOut()

  return (
    <Menu label="Menu">
      <Menu.Trigger icon={faBars} scheme="paper" size="md" tooltipPlacement="bottom" />
      <Menu.Items placement="bottom-left" className="w-[230px]">
        {PAGES.map(({ to, label }) => (
          <Menu.Item key={to} to={to} current={isCurrentPage(to, pathname)} className="min-h-10">
            {label}
          </Menu.Item>
        ))}
        <Menu.Divider />
        <Menu.Item variant="danger" onClick={signOut} className="min-h-10">
          Log out
        </Menu.Item>
      </Menu.Items>
    </Menu>
  )
}
