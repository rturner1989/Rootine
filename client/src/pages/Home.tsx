import Headline from '../components/home/Headline'
import HomeSkeleton from '../components/home/HomeSkeleton'
import SimpleView from '../components/home/SimpleView'
import Action from '../components/ui/Action'
import ErrorState from '../components/ui/errors/ErrorState'
import { usePlants } from '../hooks/usePlants'
import { useSpaces } from '../hooks/useSpaces'
import { homeRooms } from '../utils/homeRooms'

export default function Home() {
  const { data: plants, isPending: plantsPending, refetch: refetchPlants } = usePlants()
  const { data: spaces, isPending: spacesPending, refetch: refetchSpaces } = useSpaces()

  // Data first, so a refresh that fails keeps what is on screen.
  function renderBody() {
    if (plants && spaces) {
      const rooms = homeRooms(spaces, plants)
      return (
        <>
          {rooms.length > 0 && <Headline rooms={rooms} />}
          <SimpleView rooms={rooms} />
        </>
      )
    }

    // Not isLoading: a first load paused offline is pending without fetching.
    if (plantsPending || spacesPending) return <HomeSkeleton />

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
