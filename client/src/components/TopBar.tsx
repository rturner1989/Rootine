import { faPenToSquare } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { AnimatePresence } from 'motion/react'
import { useLocation } from 'react-router-dom'
import { useShowsWeather } from '../hooks/useShowsWeather'
import Logo from './Logo'
import NotificationsTrigger from './notifications/NotificationsTrigger'
import SearchButton from './search/SearchButton'
import MainMenu from './topBar/MainMenu'
import WeatherPill from './topBar/WeatherPill'
import Action from './ui/Action'

export default function TopBar() {
  const { pathname } = useLocation()
  const showsWeather = useShowsWeather()

  return (
    <header className="top-bar relative z-40 shrink-0">
      <div className="grid grid-cols-[minmax(max-content,1fr)_minmax(120px,380px)_minmax(max-content,1fr)] items-center gap-3.5 w-full max-w-[1600px] mx-auto px-6 py-3">
        <div className="flex items-center gap-3.5">
          <MainMenu />
          <Logo to="/" size="sm" />
        </div>

        <SearchButton />

        <div className="flex items-center justify-end gap-3.5">
          <AnimatePresence>{showsWeather && <WeatherPill />}</AnimatePresence>
          <nav aria-label="Primary">
            <Action to="/journal" aria-current={pathname === '/journal' ? 'page' : undefined}>
              <FontAwesomeIcon icon={faPenToSquare} className="w-3 h-3 text-emerald" />
              Journal
            </Action>
          </nav>
          <NotificationsTrigger />
        </div>
      </div>
    </header>
  )
}
