import { useEffect, useEffectEvent, useState } from 'react'
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom'
import { useDebouncedValue } from './useDebouncedValue'

type SearchQueryParam = {
  query: string
  settledQuery: string
  setQuery: (query: string) => void
}

// A search field whose text lives in the address as `?q=`, so a link can
// arrive with a search filled in and Back returns to it.
//
// The field reads its own state, not the address: React Router applies address
// changes as a transition, and an input bound straight to one drops letters.
// The two meet in two places:
//
//   typing       the address follows after a pause, replacing the entry
//   link, Back   the field takes the address
//
// `settledQuery` is the text once typing pauses: search with that one, so a
// request that spends quota isn't sent per letter.
//
// Replaced entries are skipped on the way back in. They are this hook's own
// writes, and a late one would overwrite what has been typed since.
export function useSearchQueryParam(): SearchQueryParam {
  const [searchParams, setSearchParams] = useSearchParams()
  const { key, pathname } = useLocation()
  const navigationType = useNavigationType()
  const addressQuery = searchParams.get('q') ?? ''
  const [query, setQuery] = useState(addressQuery)
  const [seenKey, setSeenKey] = useState(key)
  // A page stays mounted through its exit with the next page's address, so
  // both directions check it is still at home.
  const [homePath] = useState(pathname)
  // The browser's address changes before React Router renders the next page. A
  // late write in that gap would replace the page being opened, so it checks
  // the real address too.
  const [homeBrowserPath] = useState(() => window.location.pathname)

  if (key !== seenKey) {
    setSeenKey(key)
    if (navigationType !== 'REPLACE' && pathname === homePath) setQuery(addressQuery)
  }

  const settledQuery = useDebouncedValue(query, 300).trim()

  const writeToAddress = useEffectEvent((nextQuery: string) => {
    if (nextQuery === addressQuery || pathname !== homePath) return
    if (window.location.pathname !== homeBrowserPath) return

    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current)
        if (nextQuery) params.set('q', nextQuery)
        else params.delete('q')
        return params
      },
      { replace: true },
    )
  })

  useEffect(() => {
    writeToAddress(settledQuery)
  }, [settledQuery])

  return { query, settledQuery, setQuery }
}
