// How the house is standing, which is all the drawing is told about why:
//
//   loading      nothing drawn; the page shows bare rooms meanwhile
//   shut-lit     closed up, lights on: no rooms, or an arrival still loading
//   shut-unlit   closed up, lights off: Home failed to load
//   opening      the shut house lifts away and the rooms drop in
//   open         the rooms
export type HouseStanding = 'loading' | 'shut-lit' | 'shut-unlit' | 'opening' | 'open'

export function isShut(standing: HouseStanding): boolean {
  return standing === 'shut-lit' || standing === 'shut-unlit'
}

// roomCount is null until the lists are in. An opening is due after an arrival,
// or once a first room is there; it waits for the dialog that room came from.
type Situation = {
  hasFailed: boolean
  roomCount: number | null
  isOpeningDue: boolean
  isDialogOpen: boolean
}

export function houseStanding({ hasFailed, roomCount, isOpeningDue, isDialogOpen }: Situation): HouseStanding {
  if (hasFailed) return 'shut-unlit'
  if (roomCount === null) return isOpeningDue ? 'shut-lit' : 'loading'
  if (roomCount === 0) return 'shut-lit'
  if (!isOpeningDue) return 'open'

  return isDialogOpen ? 'shut-lit' : 'opening'
}
