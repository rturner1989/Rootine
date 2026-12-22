import { partialMatchKey, queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { request } from '../api/client'
import { queryKeys } from '../api/queryKeys'
import { careLogSchema } from '../types/careLog'
import { plantSchema } from '../types/plant'

type PlantWriteData = {
  species_id?: number | null
  space_id: number
  nickname?: string
  notes?: string | null
  acquired_at?: string | null
  last_watered_at?: string | null
  last_fed_at?: string | null
}

// performed_on is a picked earlier day; the server turns it into a time.
// Today sends none, so the server stamps now: the device's "today" can be a
// day off the server's near midnight, and must not decide the log's day.
type CareLogWriteData = {
  care_type: string
  performed_on?: string
  notes?: string | null
}

export function usePlants(spaceId?: number | null) {
  return useQuery({
    queryKey: queryKeys.plants.list(spaceId),
    queryFn: () => request(`/api/v1/plants${spaceId ? `?space_id=${spaceId}` : ''}`, z.array(plantSchema)),
  })
}

export function plantQuery(id: number) {
  return queryOptions({
    queryKey: queryKeys.plants.detail(id),
    queryFn: () => request(`/api/v1/plants/${id}`, plantSchema),
  })
}

// `id` arrives as a string from useParams() at the Plant Detail route, while
// the hover prefetch passes plant.id as a number. Both go through
// plantQuery(Number(...)) so they land in the same cache slot — a key that
// differed by type would prefetch an entry the page never reads.
export function usePlant(id?: number | string | null) {
  return useQuery({ ...plantQuery(Number(id)), enabled: !!id })
}

export function useCreatePlant() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: PlantWriteData) =>
      request('/api/v1/plants', plantSchema, { method: 'POST', body: JSON.stringify({ plant: data }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.plants.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.spaces.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.journal.all })
      // The Me page's stats (plant count, vitality) are the same
      // aggregates the dashboard shows, so they go stale on the same
      // events. The profile cache also backs the sidebar.
      queryClient.invalidateQueries({ queryKey: queryKeys.profile })
    },
  })
}

export function useUpdatePlant() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: PlantWriteData & { id: number }) =>
      request(`/api/v1/plants/${id}`, plantSchema, { method: 'PATCH', body: JSON.stringify({ plant: data }) }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.plants.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.plants.detail(variables.id) })
      // A space move shifts plants_count on both rooms.
      queryClient.invalidateQueries({ queryKey: queryKeys.spaces.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.journal.all })
      // Every photo carries its plant's nickname.
      queryClient.invalidateQueries({ queryKey: queryKeys.photos.all })
      // Rescheduling on an environment change moves vitality.
      queryClient.invalidateQueries({ queryKey: queryKeys.profile })
      // Editing the care anchors clears the plant's care-due notification
      // server-side, and that resolution arrives on no channel.
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
    },
  })
}

export function useDeletePlant() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => request(`/api/v1/plants/${id}`, z.void(), { method: 'DELETE' }),
    onSuccess: (_, id) => {
      // The detail page is still mounted here and re-renders before it
      // navigates away. Invalidating its plant and care logs refetches them,
      // and so does removing a query something still watches, so either way
      // they 404. Drop only the unwatched ones and leave the watched ones out
      // of the invalidation; they're garbage-collected once the page goes.
      // Prefix matching takes the care logs with the detail key.
      const deletedPlant = queryKeys.plants.detail(id)
      queryClient.removeQueries({ queryKey: deletedPlant, predicate: (query) => query.getObserversCount() === 0 })
      queryClient.invalidateQueries({
        queryKey: queryKeys.plants.all,
        predicate: (query) => !partialMatchKey(query.queryKey, deletedPlant),
      })
      queryClient.invalidateQueries({ queryKey: queryKeys.spaces.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.journal.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.photos.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
      queryClient.invalidateQueries({ queryKey: queryKeys.profile })
    },
  })
}

export function useCareLogs(plantId?: number | null, careType?: string) {
  const queryParams = careType ? `?care_type=${careType}` : ''
  return useQuery({
    queryKey: queryKeys.plants.careLogs(Number(plantId), careType),
    queryFn: () => request(`/api/v1/plants/${plantId}/care_logs${queryParams}`, z.array(careLogSchema)),
    enabled: !!plantId,
  })
}

// `plantId` arrives as `plant?.id` (LogCareDialog, useQuickCare): the
// dialog or wheel renders while its plant is still null, so the hook takes
// `undefined` the way usePlant/useCareLogs do. mutate() only runs once a
// plant exists.
export function useLogCare(plantId: number | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CareLogWriteData) =>
      request(`/api/v1/plants/${plantId}/care_logs`, careLogSchema, {
        method: 'POST',
        body: JSON.stringify({ care_log: data }),
      }),
    onSuccess: () => {
      // Narrows plantId without a non-null assertion; see above.
      if (plantId == null) return

      // Prefix-cascades to ['plants', plantId, 'careLogs', ...] too.
      queryClient.invalidateQueries({ queryKey: queryKeys.plants.detail(plantId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.plants.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
      // A care log is also a journal event — refresh the timeline.
      queryClient.invalidateQueries({ queryKey: queryKeys.journal.all })
      // Care logs move the streak, care-log count and vitality — all on
      // the Me page's stats.
      queryClient.invalidateQueries({ queryKey: queryKeys.profile })
      // Logging care deletes the plant's care-due notification server-side,
      // which arrives on no channel — the bell stays stale without a refetch.
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
    },
  })
}
