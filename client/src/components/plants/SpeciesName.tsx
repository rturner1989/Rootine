import type { SpeciesIndexResult } from '../../types/species'

export type SpeciesNameProps = {
  species: SpeciesIndexResult
}

export default function SpeciesName({ species }: SpeciesNameProps) {
  return (
    <div className="min-w-0">
      <div className="text-sm font-bold text-ink truncate">{species.common_name}</div>
      {species.scientific_name && (
        <div className="font-display italic text-xs text-ink-soft truncate">{species.scientific_name}</div>
      )}
    </div>
  )
}
