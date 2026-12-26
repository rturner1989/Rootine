import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import type { Plant } from '../../types/plant'
import { FADE } from '../../utils/motion'
import { pictureUrl } from '../../utils/plant/pictures'

// Decoration: the tile's link already says the plant's state in words. The box
// keeps its size before a picture arrives and after one fails, so the tile never
// moves. A failed picture hides at once rather than fading out its broken-image
// mark, and the failure belongs to its address, so the next state's still shows.
export default function PlantPicture({ plant }: { plant: Plant }) {
  const url = pictureUrl(plant)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  return (
    <span aria-hidden="true" className="relative block w-[90px] h-[105px] shrink-0">
      <AnimatePresence initial={false}>
        <motion.img
          key={url}
          src={url}
          alt=""
          width={90}
          height={105}
          loading="lazy"
          decoding="async"
          onError={() => setFailedUrl(url)}
          className={`absolute inset-0 ${url === failedUrl ? 'invisible' : ''}`}
          {...FADE}
        />
      </AnimatePresence>
    </span>
  )
}
