import type { ReactNode, Ref } from 'react'
import { SHUT_PICTURE_PX, shutPictureUrl } from '../../utils/house/shutPictures'

// hasPicture: the house view leaves the picture out once the drawing itself
// stands in its place. slotRef: that place, which the drawing measures.
export type ShutHouseProps = {
  isLit: boolean
  hasPicture?: boolean
  slotRef?: Ref<HTMLDivElement>
  children?: ReactNode
}

// The house shut, beside whatever there is to say about it. The picture is
// decoration and may not arrive, so its place is kept without it. The words sit
// above the drawing, which covers the whole view, and scroll by themselves in a
// window too short for them. Their inner padding is room for the shadows and focus
// rings the scrolling would cut off. Where there isn't room for both (Home's cards
// beside them at 1024px), the picture gives way, so two buttons still fit in a row.
export default function ShutHouse({ isLit, hasPicture = true, slotRef, children }: ShutHouseProps) {
  return (
    <div className="flex items-center justify-center gap-14 min-h-0">
      <div ref={slotRef} className="w-[300px] min-w-0 aspect-square">
        {hasPicture && <img src={shutPictureUrl(isLit)} alt="" width={SHUT_PICTURE_PX} height={SHUT_PICTURE_PX} />}
      </div>
      {children && (
        <div className="relative z-10 flex flex-col items-start gap-3 w-[392px] min-w-[372px] max-h-full overflow-y-auto -m-4 p-4 [&>*]:shrink-0">
          {children}
        </div>
      )}
    </div>
  )
}
