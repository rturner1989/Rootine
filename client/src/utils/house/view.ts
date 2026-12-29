import type { Plant } from '../../types/plant'
import { byCareNeeded } from '../care/order'
import type { DayRow, RowKey } from '../home/nextFewDays'
import { type HouseRoom, SHOWN_PER_ROOM } from './rooms'

// What the house shows in front of itself, as it lives in the address:
//   plant_id=3                  a plant brought forward, with its quick look
//   more=space-7 / more=day-0   the plants a room or a Next few days row
//                               doesn't show, in a list
export type ShownList = { kind: 'space'; spaceId: number } | { kind: 'day'; row: RowKey }
export type HouseView = { kind: 'house' } | { kind: 'plant'; plantId: number } | { kind: 'list'; list: ShownList }

export const HOUSE_VIEW: HouseView = { kind: 'house' }

// The share of the house's width the details column takes, read by the column
// and by the scene, which frames the rest.
export const DETAILS_SHARE = 0.54

function listParam(list: ShownList): string {
  return list.kind === 'space' ? `space-${list.spaceId}` : `day-${list.row}`
}

function readList(value: string): ShownList | null {
  const [kind, id] = value.split(/-(.*)/s)
  if (kind === 'space' && /^\d+$/.test(id ?? '')) return { kind: 'space', spaceId: Number(id) }
  if (kind !== 'day') return null
  if (id === 'overdue') return { kind: 'day', row: 'overdue' }
  if (/^\d$/.test(id ?? '')) return { kind: 'day', row: Number(id) as RowKey }

  return null
}

export function readView(search: URLSearchParams): HouseView {
  const plantId = search.get('plant_id')
  if (plantId && /^\d+$/.test(plantId)) return { kind: 'plant', plantId: Number(plantId) }

  const more = search.get('more')
  const list = more ? readList(more) : null
  if (list) return { kind: 'list', list }

  return HOUSE_VIEW
}

// The address for a view: opening one drops space_id, which named a room to
// arrive at, and the other view's parameter.
export function viewSearch(current: URLSearchParams, view: HouseView): URLSearchParams {
  const next = new URLSearchParams(current)
  for (const key of ['plant_id', 'more', 'space_id']) next.delete(key)
  if (view.kind === 'plant') next.set('plant_id', String(view.plantId))
  if (view.kind === 'list') next.set('more', listParam(view.list))

  return next
}

// Whether the address names something real: one of the person's plants, or a
// list with plants in it. Anything else is the house.
export function judgeView(view: HouseView, plants: Plant[], rooms: HouseRoom[], days: DayRow[]): HouseView {
  if (view.kind === 'plant') return plants.some((plant) => plant.id === view.plantId) ? view : HOUSE_VIEW
  if (view.kind === 'list') return listContent(view.list, plants, rooms, days) ? view : HOUSE_VIEW

  return view
}

export type ListContent = { eyebrow: string; title: string; plants: Plant[] }

// What a list shows: a room's plants that need care but aren't drawn, or a
// Next few days row's plants beyond the five it shows. Null when it has none.
export function listContent(list: ShownList, plants: Plant[], rooms: HouseRoom[], days: DayRow[]): ListContent | null {
  if (list.kind === 'space') {
    const room = rooms.find(({ id }) => id === list.spaceId)
    if (!room) return null

    const drawn = new Set(room.plants.map(({ id }) => id))
    const rest = plants
      .filter((plant) => plant.space_id === room.id && plant.care_due.length > 0 && !drawn.has(plant.id))
      .sort(byCareNeeded)
    if (rest.length === 0) return null

    return { eyebrow: `${room.name} · needs care`, title: `${rest.length} more in ${room.name}`, plants: rest }
  }

  const row = days.find(({ key }) => key === list.row)
  const rest = row ? row.chips.slice(SHOWN_PER_ROOM).map(({ plant }) => plant) : []
  if (!row || rest.length === 0) return null

  const title =
    row.key === 'overdue' ? `${rest.length} more overdue` : `${rest.length} more for ${row.label.toLowerCase()}`
  return { eyebrow: `${row.label} · next few days`, title, plants: rest }
}
