import { useState } from 'react'
import Entries from './journal/Entries'
import Photos from './journal/Photos'
import FileTabs, { type FileTab } from './ui/FileTabs'

// Two tabs: the entries surface (List / Week / Month off one toggle) and Photos.
const TABS: FileTab[] = [
  { id: 'entries', label: 'Journal entries' },
  { id: 'photos', label: 'Photos' },
]

export type JournalProps = {
  plantId?: number | null
  fill?: boolean
}

// The shared journal surface — entries + Photos tabs. /journal renders it
// across all plants (no plantId); Plant Detail renders the same component
// scoped to one plant (plantId set). Single source of truth for both
// surfaces. Uses FileTabs for the folder chrome.
//
// `fill` = occupy the parent's height and scroll the panel internally, which
// needs a height-bounded parent (both /journal and Plant Detail pass it).
// Without it the panel sizes to content and the page scrolls.
export default function Journal({ plantId = null, fill = false }: JournalProps) {
  const [tab, setTab] = useState('entries')
  const label = plantId ? 'Plant journal' : 'Journal'

  return (
    <FileTabs
      tabs={TABS}
      activeId={tab}
      onChange={setTab}
      label={label}
      className={fill ? 'flex flex-col flex-1 min-h-0' : ''}
    >
      <FileTabs.Panel className={`!shadow-none !p-0 flex flex-col ${fill ? 'flex-1 min-h-0 overflow-hidden' : ''}`}>
        {tab === 'entries' ? <Entries plantId={plantId} fill={fill} /> : <Photos plantId={plantId} fill={fill} />}
      </FileTabs.Panel>
    </FileTabs>
  )
}
