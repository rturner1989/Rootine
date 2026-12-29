import type { CareType } from '../types/careLog'
import type { HealthState, Plant } from '../types/plant'
import type { Personality } from '../types/species'

// The narrator's lines in the quick look: what it says about a plant by its
// nature and health state, and what it says after a care. Third person always,
// never the plant speaking. A care log sends the reaction as its narration, so
// each line stays inside the server's 255-character limit.
const LINES: Record<Personality, Record<HealthState, string>> = {
  dramatic: {
    thriving: 'Every leaf is angled toward the light, and toward you. This is not a coincidence.',
    watchful: 'A single leaf has lowered itself by a degree. It would like that acknowledged.',
    thirsty: 'The whole plant has arranged itself into a sigh.',
    struggling: 'Collapsed across its own pot. One leaf has been let go, for effect.',
    recovering: 'Rising again, slowly, so that nobody misses it.',
  },
  prickly: {
    thriving: 'Fine. Entirely fine. It would rather you did not make a fuss.',
    watchful: 'Nothing has changed. It noticed you looking, though.',
    thirsty: 'It would never ask. It is, however, facing the watering can.',
    struggling: 'Still upright, out of spite. The soil is another matter.',
    recovering: 'It took the water. It will not be discussing it.',
  },
  chill: {
    thriving: 'Easy. Unbothered. Growing at its own pace.',
    watchful: 'Leaning a touch. No rush.',
    thirsty: 'A little slack in the leaves. It would not say no to a drink.',
    struggling: 'Drooping, and still somehow relaxed about it. You should not be.',
    recovering: 'Back to itself already. Barely a ripple.',
  },
  needy: {
    thriving: 'It has turned to face the door you came in through.',
    watchful: 'Reaching, slightly. It has been keeping count of the days.',
    thirsty: 'Leaning right out of its pot toward you.',
    struggling: 'Every frond is stretched your way. It has been a long wait.',
    recovering: 'Perked up the moment the water landed, and has not looked away since.',
  },
  stoic: {
    thriving: 'Unmoved. Which, for this one, is contentment.',
    watchful: 'Exactly as it was yesterday. And the day before.',
    thirsty: 'One dry tip. That is the entire complaint.',
    struggling: 'It will not droop. One leaf has yellowed instead, quietly.',
    recovering: 'A new shoot. No comment.',
  },
}

const REACTIONS: Record<CareType, Record<Personality, string>> = {
  watering: {
    dramatic: 'It lifts, leaf by leaf, as if returning from a great distance.',
    prickly: 'It accepts the water. This changes nothing between you.',
    chill: 'A long drink. A small, easy stretch.',
    needy: 'It all but leans into the watering can.',
    stoic: 'The soil darkens. That is all you get.',
  },
  feeding: {
    dramatic: 'It receives the feed like an award.',
    prickly: 'Fed. It would like it on record that it did not ask.',
    chill: 'Feed taken, gratefully, without ceremony.',
    needy: 'It will remember this. It remembers everything.',
    stoic: 'Fed. Expect results in a month, not a moment.',
  },
}

export const RAIN_LINE = 'Out in the rain, which is doing your job for you today.'

// A plant with no species is drawn chill, so it is spoken of as chill too.
function natureOf(plant: Plant): Personality {
  return plant.species?.personality ?? 'chill'
}

export function narratorLine(plant: Plant): string {
  if (plant.left_to_rain) return RAIN_LINE

  return LINES[natureOf(plant)][plant.health_state]
}

export function reactionLine(plant: Plant, careType: CareType): string {
  return REACTIONS[careType][natureOf(plant)]
}
