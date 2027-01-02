import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import {
  faClock,
  faLocationDot,
  faPenToSquare,
  faSeedling,
  faStethoscope,
  faTrashCan,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useState, useTransition } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import SegmentedControl from '../components/form/SegmentedControl'
import Journal from '../components/Journal'
import PlantAvatar from '../components/plants/Avatar'
import CareRingsRow from '../components/plants/CareRingsRow'
import CareView from '../components/plants/CareView'
import DeletePlantDialog from '../components/plants/DeletePlantDialog'
import EditPlantDialog from '../components/plants/EditPlantDialog'
import LogCareDialog from '../components/plants/LogCareDialog'
import SpeciesView from '../components/plants/SpeciesView'
import Action from '../components/ui/Action'
import Badge from '../components/ui/Badge'
import Breadcrumb, { type BreadcrumbItem } from '../components/ui/Breadcrumb'
import ErrorState from '../components/ui/errors/ErrorState'
import Heading from '../components/ui/Heading'
import Menu from '../components/ui/Menu'
import Quote from '../components/ui/Quote'
import RadialWheel, { type RadialWheelSpoke } from '../components/ui/RadialWheel'
import Skeleton from '../components/ui/Skeleton'
import { useToast } from '../context/ToastContext'
import { NotFoundError } from '../errors/NotFoundError'
import { usePhotoPicker } from '../hooks/usePhotoPicker'
import { usePlant } from '../hooks/usePlants'
import { useSpecies } from '../hooks/useSpecies'
import { getPlantHeroQuote } from '../personality/heroQuotes'
import type { CareType } from '../types/careLog'
// Aliased — the page component below is also named `Plant`, and the two
// live in separate namespaces (type vs. value) but Biome's noRedeclare
// still flags the shadow.
import type { Plant as PlantRecord } from '../types/plant'
import { roomAddress, roomPlantAddress } from '../utils/address'
import { plantAgeLabel } from '../utils/plant/age'

type PlantDialog = 'edit' | 'log' | 'delete'

// dialog/message are mutually exclusive by construction — every menuActions
// entry sets exactly one (doctor is the only entry without a dialog, and
// the only one with a message) — mirrored as independently-optional fields
// rather than a discriminated union.
type PlantMenuAction = {
  id: string
  label: string
  icon: IconDefinition
  dialog?: PlantDialog
  variant?: 'danger'
  message?: string
}

// Six spokes match RadialWheel's SIX_SPOKE_SWEEPS preset (12/6 + 2/4/8/10).
// The two disabled ones show what is coming, and keep the layout from having
// to be rebalanced when it arrives.
export const PLANT_ACTION_SPOKES: RadialWheelSpoke[] = [
  { id: 'water', icon: '💧', label: 'Water' },
  { id: 'feed', icon: '🌱', label: 'Feed' },
  { id: 'photo', icon: '📷', label: 'Photo' },
  { id: 'doctor', icon: '🩺', label: 'Doctor' },
  { id: 'note', icon: '📝', label: 'Note', disabled: true, disabledReason: 'Coming soon' },
  { id: 'move', icon: '🪴', label: 'Move', disabled: true, disabledReason: 'Coming soon' },
]

function ageLabel(plant: PlantRecord): string {
  return `${plantAgeLabel(plant.acquired_at ?? plant.created_at)} with you`
}

function primaryActionFor(plant: PlantRecord): 'water' | 'feed' | null {
  if (plant.water_status === 'overdue') return 'water'
  if (plant.feed_status === 'overdue') return 'feed'
  if (plant.water_status === 'due_today') return 'water'
  if (plant.feed_status === 'due_today') return 'feed'
  return null
}

const CARE_RING_PLACEHOLDERS = [1, 2, 3, 4]

function renderLoading() {
  return (
    <Skeleton.Region label="Loading this plant…" className="flex flex-col gap-8 px-6 py-6 overflow-x-hidden">
      <Skeleton variant="line" className="h-2.5 w-40" />
      <div className="flex flex-row items-center justify-center gap-10">
        <div className="shrink-0 w-[440px] h-[440px] rounded-full border-2 border-dashed border-paper-edge flex items-center justify-center">
          <Skeleton variant="round" className="w-[150px] h-[150px]" />
        </div>
        <div className="flex flex-col items-start gap-3 w-full max-w-md">
          <Skeleton variant="line" className="h-8 w-3/5" />
          <Skeleton variant="line" className="h-3.5 w-2/5" />
          <div className="flex gap-2 mt-2">
            <Skeleton variant="round" className="h-6 w-24" />
            <Skeleton variant="round" className="h-6 w-20" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-3">
        {CARE_RING_PLACEHOLDERS.map((placeholder) => (
          <Skeleton key={placeholder} className="h-24" />
        ))}
      </div>
    </Skeleton.Region>
  )
}

export default function Plant() {
  const navigate = useNavigate()
  const { id, spaceId } = useParams()
  const toast = useToast()
  const { data: plant, isPending, error, fetchStatus, isFetchedAfterMount, refetch } = usePlant(id)
  const [view, setView] = useState('care')
  const [, startViewTransition] = useTransition()
  const [activeDialog, setActiveDialog] = useState<PlantDialog | null>(null)
  const [logDefaultCareType, setLogDefaultCareType] = useState<CareType>('watering')
  const { data: liveSpecies, isFetching: speciesFetching } = useSpecies(plant?.species?.id, {
    enabled: view === 'species',
  })
  const species = liveSpecies ?? plant?.species
  const { openPicker } = usePhotoPicker(plant?.id)

  // The plant moved since the address was made, or was just moved from here. Or the
  // copy kept is from before the move, and it is the copy that is wrong: so the
  // server is asked, and only its answer changes the address.
  const isElsewhere = plant !== undefined && spaceId !== undefined && spaceId !== String(plant.space.id)
  const isAnswerIn = isFetchedAfterMount && fetchStatus === 'idle' && !error
  useEffect(() => {
    if (isElsewhere && !isFetchedAfterMount) refetch({ cancelRefetch: false })
  }, [isElsewhere, isFetchedAfterMount, refetch])

  function handleViewChange(next: string): void {
    startViewTransition(() => setView(next))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Not isLoading: a first load paused offline is pending without fetching, and
  // would fall through to the 404 for a plant that exists.
  if (isPending) return renderLoading()

  // A failed background refetch keeps showing the cached plant; only a 404
  // means it's gone.
  const notFound = error instanceof NotFoundError

  if (!plant && error && !notFound) {
    return (
      <ErrorState
        scheme="500"
        title={
          <>
            Couldn't open <em>this plant</em>
          </>
        }
        description="Something went wrong loading it. Try again, or head back to Home."
        actions={[
          <Action key="retry" type="button" variant="primary" onClick={() => refetch()}>
            Try again
          </Action>,
          <Action key="home" to="/">
            Back to Home
          </Action>,
        ]}
      />
    )
  }

  if (!plant || notFound) {
    return (
      <ErrorState
        scheme="404"
        title={
          <>
            That plant isn't <em>in your greenhouse</em>
          </>
        }
        description="It may have been removed, or the link is wrong."
        actions={[
          <Action key="home" variant="primary" to="/">
            Back to Home
          </Action>,
        ]}
      />
    )
  }

  const isUrgent = plant.water_status === 'overdue' || plant.feed_status === 'overdue'
  const primary = primaryActionFor(plant)
  const spokes = PLANT_ACTION_SPOKES.map((spoke) => ({ ...spoke, primary: spoke.id === primary }))

  function openLogDialog(type: CareType): void {
    setLogDefaultCareType(type)
    setActiveDialog('log')
  }

  function handleSpoke(spokeId: string): void {
    if (spokeId === 'water') {
      openLogDialog('watering')
      return
    }
    if (spokeId === 'feed') {
      openLogDialog('feeding')
      return
    }
    if (spokeId === 'photo') {
      openPicker()
      return
    }
    if (spokeId === 'doctor') {
      toast.info('Plant Doctor coming soon')
    }
  }

  const menuActions: PlantMenuAction[] = [
    { id: 'edit', label: 'Edit plant', icon: faPenToSquare, dialog: 'edit' },
    { id: 'log', label: 'Log care', icon: faSeedling, dialog: 'log' },
    { id: 'doctor', label: 'Plant Doctor', icon: faStethoscope, message: 'Plant Doctor coming soon' },
    { id: 'delete', label: 'Delete plant', icon: faTrashCan, variant: 'danger', dialog: 'delete' },
  ]

  function handleMenuAction(action: PlantMenuAction): void {
    if (action.dialog === 'log') {
      openLogDialog('watering')
      return
    }
    if (action.dialog) {
      setActiveDialog(action.dialog)
      return
    }
    // menuActions sets `message` on the one entry without a `dialog`
    // (doctor) — this branch only runs for that entry, so it's always set.
    toast.info(action.message as string)
  }

  const ageText = ageLabel(plant)
  const personalityQuote = plant.species?.personality ? getPlantHeroQuote(plant.species.personality, plant.id) : null

  const overflowMenu = (
    <Menu label="Plant actions">
      <Menu.Trigger />
      <Menu.Items>
        {menuActions.map((action) => (
          <Menu.Item
            key={action.id}
            icon={action.icon}
            variant={action.variant}
            onClick={() => handleMenuAction(action)}
          >
            {action.label}
          </Menu.Item>
        ))}
      </Menu.Items>
    </Menu>
  )

  const breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Home', to: '/' },
    { label: plant.space.name, to: roomAddress(plant.space.id) },
    { label: plant.nickname },
  ]

  return (
    <div className="flex flex-col gap-8 px-6 py-6 overflow-x-hidden">
      {isElsewhere && isAnswerIn && <Navigate to={roomPlantAddress(plant.space.id, plant.id)} replace />}
      <div className="flex items-center justify-between gap-3">
        <Breadcrumb items={breadcrumbItems} />
        {overflowMenu}
      </div>

      <header className="flex flex-row items-center justify-center gap-10">
        <div className="shrink-0">
          <RadialWheel
            size="lg"
            showOrbit
            urgent={isUrgent}
            spokes={spokes}
            onSpoke={handleSpoke}
            open
            onOpenChange={() => {}}
            centreLabel={plant.nickname}
            centreSlot={
              <span
                className={`relative w-full h-full rounded-full plant-portrait-glass ${
                  isUrgent ? 'plant-portrait-urgent' : ''
                } flex items-center justify-center`}
              >
                <span className="relative z-[2]">
                  <PlantAvatar imageUrl={plant.species?.image_url} size="3xl" shape="circle" />
                </span>
              </span>
            }
          />
        </div>

        <div className="flex flex-col items-start gap-2 max-w-md">
          {personalityQuote && (
            <Quote scheme="coral" size="lg">
              {personalityQuote}
            </Quote>
          )}
          <Heading as="h1" variant="display-lg" className="text-ink">
            {plant.nickname}
          </Heading>
          {plant.species?.scientific_name && (
            <p className="font-display italic text-sm text-ink-soft">{plant.species.scientific_name}</p>
          )}
          <div className="flex items-center flex-wrap gap-2 mt-2">
            <Badge scheme="emerald" size="sm" icon={<FontAwesomeIcon icon={faLocationDot} className="w-2.5 h-2.5" />}>
              {plant.space.name}
            </Badge>
            <Badge scheme="sunshine" size="sm" icon={<FontAwesomeIcon icon={faClock} className="w-2.5 h-2.5" />}>
              {ageText}
            </Badge>
          </div>
        </div>
      </header>

      <CareRingsRow plant={plant} />

      <div className="self-start">
        <SegmentedControl
          label="Plant view"
          labelHidden
          value={view}
          onChange={handleViewChange}
          options={[
            { value: 'care', label: 'Care', icon: '💧' },
            { value: 'species', label: 'Species', icon: '🌿', loading: speciesFetching },
            { value: 'journal', label: 'Journal', icon: '📖' },
          ]}
        />
      </div>

      {view === 'care' && <CareView plant={plant} />}
      {view === 'species' && <SpeciesView species={species} />}
      {view === 'journal' && (
        <div className="flex flex-col h-[80dvh] shrink-0">
          <Journal plantId={plant.id} fill />
        </div>
      )}

      <EditPlantDialog
        plant={plant}
        open={activeDialog === 'edit'}
        onClose={() => setActiveDialog(null)}
        onDeleteRequest={() => setActiveDialog('delete')}
      />
      <LogCareDialog
        plant={plant}
        open={activeDialog === 'log'}
        onClose={() => setActiveDialog(null)}
        defaultCareType={logDefaultCareType}
      />
      <DeletePlantDialog
        plant={plant}
        open={activeDialog === 'delete'}
        onClose={() => setActiveDialog(null)}
        onDeleted={() => navigate('/')}
      />
    </div>
  )
}
