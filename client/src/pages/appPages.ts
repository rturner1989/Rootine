import { lazy } from 'react'

// The signed-in pages, each code-split. Kept as loaders so preloadAppPages can
// fetch every chunk ahead of the first visit: otherwise the first click on a
// tab waits on its code behind the route fallback before the page's own
// skeleton can even render.
const pageLoaders = {
  Today: () => import('./Today'),
  House: () => import('./House'),
  Plant: () => import('./Plant'),
  Journal: () => import('./Journal'),
  Me: () => import('./Me'),
  Encyclopedia: () => import('./encyclopedia/Encyclopedia'),
  SpeciesDetail: () => import('./encyclopedia/SpeciesDetail'),
}

export const Today = lazy(pageLoaders.Today)
export const House = lazy(pageLoaders.House)
export const Plant = lazy(pageLoaders.Plant)
export const Journal = lazy(pageLoaders.Journal)
export const Me = lazy(pageLoaders.Me)
export const Encyclopedia = lazy(pageLoaders.Encyclopedia)
export const SpeciesDetail = lazy(pageLoaders.SpeciesDetail)

// A failed preload is harmless: the page's own lazy() retries on navigation.
export function preloadAppPages(): Promise<unknown> {
  return Promise.allSettled(Object.values(pageLoaders).map((load) => load()))
}
