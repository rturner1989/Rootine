import { useQuery } from '@tanstack/react-query'
import { request } from '../api/client'
import { queryKeys } from '../api/queryKeys'
import { weatherResponseSchema } from '../types/weather'

// Forecast from the Rails proxy of Open-Meteo. The server caches it 30 min
// per coordinate pair (rounded to 2 decimals); staleTime here skips
// refetches while the user moves around the app.
export function useWeather() {
  const query = useQuery({
    queryKey: queryKeys.weather,
    queryFn: () => request('/api/v1/weather', weatherResponseSchema),
    staleTime: 1000 * 60 * 15,
  })

  return {
    today: query.data?.today ?? null,
    week: query.data?.week ?? [],
    locationLabel: query.data?.location_label ?? null,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}
