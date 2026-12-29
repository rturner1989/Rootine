import type { Plant } from '../../src/types/plant'
import type { Space } from '../../src/types/space'
import type { Species } from '../../src/types/species'

// Records as the API sends them, every field present so they pass the schemas.

export function speciesRecord(overrides: Partial<Species> = {}): Species {
  return {
    id: 1,
    common_name: 'Monstera Deliciosa',
    scientific_name: 'Monstera deliciosa',
    watering_frequency_days: 7,
    feeding_frequency_days: 30,
    light_requirement: null,
    humidity_preference: null,
    temperature_min: null,
    temperature_max: null,
    toxicity: null,
    pet_safe: null,
    difficulty: null,
    growth_rate: null,
    personality: 'dramatic',
    shape: 'leafy',
    popular: true,
    description: null,
    care_tips: null,
    image_url: null,
    suggested_light_level: 'medium',
    suggested_temperature_level: 'average',
    suggested_humidity_level: 'average',
    plant_levels: {
      light: ['low', 'medium', 'bright'],
      temperature: ['cool', 'average', 'warm'],
      humidity: ['dry', 'average', 'humid'],
    },
    ...overrides,
  }
}

export function spaceRecord(overrides: Partial<Space> = {}): Space {
  return {
    id: 1,
    name: 'Living Room',
    icon: 'couch',
    category: 'indoor',
    light_level: 'medium',
    temperature_level: 'average',
    humidity_level: 'average',
    open_to_rain: false,
    archived_at: null,
    plants_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

export function plantRecord(overrides: Partial<Plant> = {}): Plant {
  return {
    id: 1,
    nickname: 'Monty',
    notes: null,
    space_id: 1,
    space: spaceRecord(),
    species: speciesRecord(),
    calculated_watering_days: 7,
    calculated_feeding_days: 30,
    water_status: 'healthy',
    feed_status: 'healthy',
    health_state: 'thriving',
    care_due: [],
    left_to_rain: false,
    days_until_water: 5,
    days_until_feed: 20,
    last_watered_at: null,
    last_fed_at: null,
    acquired_at: null,
    created_at: '2026-01-01T00:00:00Z',
    photo: null,
    ...overrides,
  }
}
