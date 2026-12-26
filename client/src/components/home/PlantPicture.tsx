import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import type { Plant } from '../../types/plant'
import { FADE } from '../../utils/motion'
import { pictureUrl } from '../../utils/plant/pictures'

// Decoration: the tile's link already says the plant's state in words. The box
// keeps its size before a picture arrives and after one fails, so the tile never
// moves. A new state's picture is loaded before the swap, so the old one stays
// until there is something to fade to. A failed picture hides at once rather
// than fading out its broken-image mark, until a later one loads.
export default function PlantPicture({ plant }: { plant: Plant }) {
  const url = pictureUrl(plant)
  const [shownUrl, setShownUrl] = useState(url)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  useEffect(() => {
    if (url === shownUrl) return

    const next = new Image()
    next.onload = () => {
      setFailedUrl(null)
      setShownUrl(url)
    }
    next.onerror = () => {
      setFailedUrl(url)
      setShownUrl(url)
    }
    next.src = url
    return () => {
      next.onload = null
      next.onerror = null
    }
  }, [url, shownUrl])

  return (
    <span aria-hidden="true" className="relative block w-[90px] h-[105px] shrink-0">
      <AnimatePresence initial={false}>
        <motion.img
          key={shownUrl}
          src={shownUrl}
          alt=""
          width={90}
          height={105}
          loading="lazy"
          decoding="async"
          onLoad={() => setFailedUrl(null)}
          onError={() => setFailedUrl(shownUrl)}
          className={`absolute inset-0 ${shownUrl === failedUrl ? 'invisible' : ''}`}
          {...FADE}
        />
      </AnimatePresence>
    </span>
  )
}
