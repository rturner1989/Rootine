import { matchPath } from 'react-router-dom'

const HOME_PATH = '/'
const ROOM_PATTERN = '/spaces/:id'
const SUMMARY_PATTERN = '/plants/:id/summary'
const PLANT_PATTERN = '/plants/:id'
const ROOM_PLANT_PATTERN = '/spaces/:spaceId/plants/:id'

// The path says where the person is (CLAUDE.md, "Addresses"):
//   Home          /, /spaces/3 (a room opened), /plants/7/summary (a plant brought forward)
//   Plant's page  /plants/7, or /spaces/3/plants/7 when it was opened from its room
export const HOME_CHILD_PATHS = [ROOM_PATTERN, SUMMARY_PATTERN]
export const PLANT_PAGE_PATHS = [PLANT_PATTERN, ROOM_PLANT_PATTERN]

type Address = { pathname: string; search: string }

function readId(id: string | null | undefined): number | null {
  return id && /^\d+$/.test(id) ? Number(id) : null
}

function idIn(pattern: string, pathname: string): number | null {
  return readId(matchPath(pattern, pathname)?.params.id)
}

export function roomAddress(roomId: number | string): string {
  return `/spaces/${encodeURIComponent(roomId)}`
}

export function plantAddress(plantId: number | string): string {
  return `/plants/${encodeURIComponent(plantId)}`
}

export function summaryAddress(plantId: number | string): string {
  return `${plantAddress(plantId)}/summary`
}

export function roomPlantAddress(roomId: number | string, plantId: number | string): string {
  return `${roomAddress(roomId)}${plantAddress(plantId)}`
}

export function roomIdIn(pathname: string): number | null {
  return idIn(ROOM_PATTERN, pathname)
}

export function summaryPlantIdIn(pathname: string): number | null {
  return idIn(SUMMARY_PATTERN, pathname)
}

// Home with nothing opened on it.
export function isWholeHome(pathname: string): boolean {
  return pathname === HOME_PATH
}

export function isHomePath(pathname: string): boolean {
  return isWholeHome(pathname) || HOME_CHILD_PATHS.some((pattern) => matchPath(pattern, pathname))
}

// The same for every address that one page answers, so a change of it is a change of page.
export function pagePath(pathname: string): string {
  if (isHomePath(pathname)) return HOME_PATH

  const plantId = matchPath(ROOM_PLANT_PATTERN, pathname)?.params.id
  return plantId ? plantAddress(plantId) : pathname
}

function movedPath(oldPlantId: string | null, oldRoomId: string | null): string | null {
  const plantId = readId(oldPlantId)
  if (plantId !== null) return summaryAddress(plantId)

  const roomId = readId(oldRoomId)
  return roomId === null ? null : roomAddress(roomId)
}

// Where an address from before rooms and summaries had paths (/?space_id=3,
// /?plant_id=7) has gone, or null for one of today's. The plant wins, as it did, and an id that
// is no number names nothing.
export function movedAddress(pathname: string, search: URLSearchParams): Address | null {
  if (!isHomePath(pathname) || !(search.has('plant_id') || search.has('space_id'))) return null

  const rest = new URLSearchParams(search)
  rest.delete('plant_id')
  rest.delete('space_id')
  const newPath = movedPath(search.get('plant_id'), search.get('space_id')) ?? pathname
  return { pathname: newPath, search: rest.toString() }
}
