import { type ComponentType, lazy, useState } from 'react'

type PageModule = { default: ComponentType }

// React.lazy suspends on a page's first render even when its code has already
// arrived, which flashed the route fallback for a frame on every first visit.
// Once preload has run, the page renders the loaded component directly. Each
// mount chooses once, so a page that started on the lazy wrapper never swaps
// component type mid-life (which would remount it and drop its state).
export function lazyPage(load: () => Promise<PageModule>) {
  let loadedPage: ComponentType | null = null
  const preload = () =>
    load().then((module) => {
      loadedPage = module.default
      return module
    })
  const LazyPage = lazy(preload)

  function Page() {
    const [LoadedPage] = useState(() => loadedPage)
    return LoadedPage ? <LoadedPage /> : <LazyPage />
  }

  return Object.assign(Page, { preload })
}

// The signed-in pages, each code-split and preloaded while the browser is
// idle, so a first click on a tab goes straight to the page.
export const Today = lazyPage(() => import('./Today'))
export const House = lazyPage(() => import('./House'))
export const Plant = lazyPage(() => import('./Plant'))
export const Journal = lazyPage(() => import('./Journal'))
export const Me = lazyPage(() => import('./Me'))
export const Encyclopedia = lazyPage(() => import('./encyclopedia/Encyclopedia'))
export const SpeciesDetail = lazyPage(() => import('./encyclopedia/SpeciesDetail'))

const appPages = [Today, House, Plant, Journal, Me, Encyclopedia, SpeciesDetail]

// A failed preload is harmless: the page's own lazy() retries on navigation.
export function preloadAppPages(): Promise<unknown> {
  return Promise.allSettled(appPages.map((page) => page.preload()))
}
