// Single home for the app's TanStack Query keys, so a resource's cache
// identity is written once and every reader and invalidator shares it.
// A key that drifts by one element fails silently: the query still runs,
// the invalidation just never lands.
//
// Two shapes, by need rather than for their own sake:
//   - a resource with one key is that key   → queryKeys.weather
//   - a resource with variants is an object → queryKeys.plants.detail(id),
//     whose `all` is the prefix its variants share and what
//     invalidateQueries matches on.
//
// Keys stay flat array tuples per the project cache-key convention — the
// nesting here is in the registry, never in the key itself.
//
// Prefix choices that matter:
//   dashboard.forDate   Today reads the undated key; the week calendar passes a date
//   plants.list         space-scoped list sits under the `plants` prefix, so
//                       invalidateQueries(plants.all) still cascades to it
//   plants.careLogs     nested under the plant, so invalidating one plant
//                       cascades to its logs
export const queryKeys = {
  profile: ['profile'],
  weather: ['weather'],
  notifications: ['notifications'],

  dashboard: {
    all: ['dashboard'],
    forDate: (date?: string | null) => (date ? ['dashboard', date] : ['dashboard']),
  },

  plants: {
    all: ['plants'],
    list: (spaceId?: number | null) => (spaceId ? ['plants', { spaceId }] : ['plants']),
    detail: (id: number) => ['plants', id],
    careLogs: (plantId: number, careType?: string) => ['plants', plantId, 'careLogs', careType],
  },

  spaces: {
    all: ['spaces'],
    list: (scope?: string) => ['spaces', scope],
    presets: ['spaces', 'presets'],
  },

  species: {
    popular: ['species', 'popular'],
    search: (query: string) => ['species', 'search', query],
    local: (query: string) => ['species', 'local', query],
    browse: (filters: unknown) => ['species', 'browse', filters],
    groupedAll: ['species', 'browse', 'grouped'],
    grouped: (filters: unknown) => ['species', 'browse', 'grouped', filters],
    detail: (id: number) => ['species', id],
    perenual: (perenualId: string) => ['species', 'perenual', perenualId],
  },

  journal: {
    all: ['journal'],
    list: (filters: unknown) => ['journal', filters],
    calendar: (from: string, to: string, filters: unknown) => ['journal', 'calendar', from, to, filters],
  },

  photos: {
    all: ['photos'],
    list: (filters: unknown) => ['photos', filters],
  },

  achievements: {
    all: ['achievements'],
    unseen: ['achievements', 'unseen'],
  },
} as const
