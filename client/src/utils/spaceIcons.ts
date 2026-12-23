import type { IconDefinition } from '@fortawesome/free-solid-svg-icons'
import {
  faBath,
  faBed,
  faBook,
  faChair,
  faCity,
  faCouch,
  faHouse,
  faLeaf,
  faSeedling,
  faTree,
  faUtensils,
} from '@fortawesome/free-solid-svg-icons'
import type { SpaceIcon } from '../types/space'

const SPACE_EMOJI: Record<SpaceIcon, string> = {
  couch: '🛋️',
  kitchen: '🍽️',
  bed: '🛏️',
  bath: '🛁',
  desk: '🪑',
  hallway: '🚪',
  study: '📚',
  conservatory: '🪴',
  patio: '🌳',
  balcony: '🌇',
  garden_bed: '🌱',
  greenhouse: '🌿',
}

const SPACE_LABELS: Record<SpaceIcon, string> = {
  couch: 'Living room',
  kitchen: 'Kitchen',
  bed: 'Bedroom',
  bath: 'Bathroom',
  desk: 'Office',
  hallway: 'Hallway',
  study: 'Study',
  conservatory: 'Conservatory',
  patio: 'Patio',
  balcony: 'Balcony',
  garden_bed: 'Garden',
  greenhouse: 'Greenhouse',
}

// The same icons as one-colour glyphs, for v3 screens, which carry no emoji.
const SPACE_GLYPHS: Record<SpaceIcon, IconDefinition> = {
  couch: faCouch,
  kitchen: faUtensils,
  bed: faBed,
  bath: faBath,
  desk: faChair,
  hallway: faHouse,
  study: faBook,
  conservatory: faLeaf,
  patio: faTree,
  balcony: faCity,
  garden_bed: faSeedling,
  greenhouse: faLeaf,
}

export const SPACE_ICON_OPTIONS = (Object.keys(SPACE_EMOJI) as SpaceIcon[]).map((slug) => ({
  slug,
  emoji: SPACE_EMOJI[slug],
  label: SPACE_LABELS[slug],
}))

// Space.icon carries '' and null alongside the enum (allow_blank column) —
// falsy input is a real case, not just an unknown slug, so it's handled
// before the lookup rather than left to fall through a plain object index.
export function getSpaceEmoji(slug?: SpaceIcon | '' | null): string | undefined {
  if (!slug) return undefined
  return SPACE_EMOJI[slug]
}

export function getSpaceGlyph(slug: SpaceIcon | '' | null): IconDefinition {
  return slug ? SPACE_GLYPHS[slug] : faHouse
}

export function formatSpaceName(name: string): string {
  if (!name) return name
  return name.toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase())
}
