import type { Ref } from 'react'
import { useAddSpace } from '../../hooks/useAddSpace'
import { PAGE_HEADING_ID } from '../../utils/home/headings'
import ArchivedSpaces from '../spaces/ArchivedSpaces'
import Action from '../ui/Action'
import Emphasis from '../ui/Emphasis'
import Heading from '../ui/Heading'

// explanation: what adding a space does, which differs between the two views.
export type NoRoomsProps = {
  explanation: string
  headingRef: Ref<HTMLHeadingElement>
  onOpenArchived: () => void
}

// What stands beside the shut house before there is a room, in either view.
export default function NoRooms({ explanation, headingRef, onOpenArchived }: NoRoomsProps) {
  const { open: openAddSpace } = useAddSpace()

  return (
    <>
      <Heading ref={headingRef} id={PAGE_HEADING_ID} tabIndex={-1} className="text-ink">
        Nobody's moved in <Emphasis>yet</Emphasis>
      </Heading>
      <p className="text-sm leading-normal text-ink-soft">{explanation}</p>
      <div className="flex flex-wrap items-center gap-2.5">
        <Action variant="flat-primary" onClick={openAddSpace}>
          Add your first space
        </Action>
        <ArchivedSpaces onOpen={onOpenArchived} />
      </div>
    </>
  )
}
