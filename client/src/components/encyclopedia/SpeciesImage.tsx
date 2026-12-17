import { useState } from 'react'

export type SpeciesImageProps = {
  imageUrl?: string | null
  className?: string
}

// The species photo: the real image_url when we have one, falling back to the
// emoji-on-gradient tile when it's missing OR fails to load (Wikipedia URLs
// 404 occasionally). Same box either way — `className` sizes the container so
// grid cells and the detail hero share one component. Decorative: the species
// name carries the meaning, so the image is aria-hidden.
// Dead links (Perenual's expiring storage URLs) fail on every mount, so the
// failure is remembered for the session: coming back to the grid goes straight
// to the fallback instead of flashing a broken image first.
const failedImageUrls = new Set<string>()

export default function SpeciesImage({ imageUrl, className = '' }: SpeciesImageProps) {
  const [errored, setErrored] = useState(() => Boolean(imageUrl && failedImageUrls.has(imageUrl)))

  if (imageUrl && !errored) {
    return (
      <img
        src={imageUrl}
        alt=""
        aria-hidden="true"
        loading="lazy"
        onError={() => {
          failedImageUrls.add(imageUrl)
          setErrored(true)
        }}
        className={`object-cover rounded-[10px] ${className}`}
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className={`species-photo rounded-[10px] flex items-center justify-center text-[54px] ${className}`}
    >
      🌿
    </span>
  )
}
