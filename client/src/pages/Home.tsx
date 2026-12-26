import { useState } from 'react'
import Headline from '../components/home/Headline'
import HomeSkeleton from '../components/home/HomeSkeleton'
import Milestones from '../components/home/Milestones'
import NextFewDays from '../components/home/NextFewDays'
import SimpleView from '../components/home/SimpleView'
import Action from '../components/ui/Action'
import ErrorState from '../components/ui/errors/ErrorState'
import { useAchievements } from '../hooks/useAchievements'
import { usePlants } from '../hooks/usePlants'
import { useSpaces } from '../hooks/useSpaces'
import { homeRooms } from '../utils/home/rooms'

export default function Home() {
  const { data: plants, isPending: plantsPending, refetch: refetchPlants } = usePlants()
  const { data: spaces, isPending: spacesPending, refetch: refetchSpaces } = useSpaces()
  const milestones = useAchievements()

  // Only while the very first attempt is on its way. A failed one, its retry, or
  // one paused offline must not keep someone from their plants.
  const waitForMilestones = milestones.isLoading && !milestones.isFetched && milestones.failureCount === 0

  // Once open, Home stays open. A request paused offline starts when the
  // connection returns, and waiting for it then would close an open dialog.
  const [hasOpened, setHasOpened] = useState(false)
  const isReady = Boolean(plants && spaces) && (hasOpened || !waitForMilestones)
  if (isReady && !hasOpened) setHasOpened(true)

  // Data first, so a refresh that fails keeps what is on screen.
  function renderBody() {
    if (plants && spaces && isReady) {
      const rooms = homeRooms(spaces, plants)
      return (
        <>
          {rooms.length > 0 && <Headline rooms={rooms} />}
          <div className="flex items-start gap-7">
            <div className="flex-1 min-w-0">
              <SimpleView rooms={rooms} />
            </div>
            <aside aria-label="This week and milestones" className="home-column">
              <NextFewDays plants={plants} />
              <Milestones hasPlants={plants.length > 0} />
            </aside>
          </div>
        </>
      )
    }

    // Not isLoading: a first load paused offline is pending without fetching.
    if (plantsPending || spacesPending || (plants && spaces)) return <HomeSkeleton />

    return (
      <ErrorState
        scheme="500"
        title={
          <>
            The house would not <em>open</em>
          </>
        }
        description="We could not load your rooms and plants. Nothing is lost. Try again in a moment."
        actions={
          <Action
            variant="flat-primary"
            onClick={() => {
              refetchPlants()
              refetchSpaces()
            }}
          >
            Try again
          </Action>
        }
      />
    )
  }

  return <div className="flex flex-col flex-1 gap-6 p-6">{renderBody()}</div>
}
