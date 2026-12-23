import {
  faDroplet,
  faFire,
  faLeaf,
  faMedal,
  faRuler,
  faSeedling,
  faStar,
  faTrophy,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons'

// Keyed by AchievementCatalogue's kinds. The emoji the server also sends is
// for v2 surfaces.
const GLYPHS: Record<string, IconDefinition> = {
  first_plant: faLeaf,
  plant_anniversary: faTrophy,
  first_measurement: faRuler,
  first_new_leaf: faSeedling,
  first_care_log: faDroplet,
  care_streak_7: faFire,
  care_streak_30: faFire,
  login_streak_7: faStar,
  login_streak_30: faStar,
}

export function milestoneGlyph(kind: string): IconDefinition {
  return GLYPHS[kind] ?? faMedal
}
