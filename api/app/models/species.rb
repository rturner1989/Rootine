# frozen_string_literal: true

# == Schema Information
#
# Table name: species
#
#  id                      :bigint           not null, primary key
#  care_tips               :text
#  common_name             :string           not null
#  description             :text
#  details_synced_at       :datetime
#  difficulty              :string
#  family                  :string
#  feeding_frequency_days  :integer
#  growth_rate             :string
#  humidity_preference     :string
#  image_source_url        :string
#  image_url               :string
#  light_requirement       :string
#  personality             :string           default("chill"), not null
#  plant_type              :string
#  poisonous_to_pets       :boolean
#  popular                 :boolean          default(FALSE), not null
#  scientific_name         :string
#  source                  :string           default("seed"), not null
#  temperature_max         :decimal(4, 1)
#  temperature_min         :decimal(4, 1)
#  toxicity                :string
#  watering_frequency_days :integer          not null
#  created_at              :datetime         not null
#  updated_at              :datetime         not null
#  external_id             :string
#
# Indexes
#
#  index_species_on_common_name             (common_name)
#  index_species_on_popular                 (popular) WHERE (popular = true)
#  index_species_on_scientific_name         (scientific_name)
#  index_species_on_source_and_external_id  (source,external_id) UNIQUE WHERE (external_id IS NOT NULL)
#
class Species < ApplicationRecord
  include PgSearch::Model
  include RemoteImage

  # Deleting a species leaves its plants, just unlinked — matches Plant's
  # `belongs_to :species, optional: true`.
  has_many :plants, dependent: :nullify

  # Below this many distinct growers, aggregates would describe one or two
  # identifiable people rather than a community pattern — suppress entirely.
  COMMUNITY_MIN_GROWERS = 5

  # Species surfaced as empty-state suggestions in the onboarding search
  # picker (before the user has typed anything). Curated for beginner
  # friendliness + iconic status. The seed reads this list and flags
  # matching rows with `popular: true` on insert/update.
  POPULAR_NAMES = [
    'Monstera Deliciosa',
    'Snake Plant',
    'Pothos',
    'Spider Plant',
    'ZZ Plant',
    'Aloe Vera'
  ].freeze

  # Collapse Species.light_requirement onto Plant's three-way picker.
  # Tolerant ranges land on 'medium' as a neutral starting point.
  SUGGESTED_LIGHT_LEVEL = {
    'bright_direct' => 'bright',
    'bright_indirect' => 'bright',
    'low' => 'low',
    'low_to_bright' => 'medium',
    'low_to_bright_indirect' => 'medium'
  }.freeze

  SUGGESTED_HUMIDITY_LEVEL = {
    'high' => 'humid',
    'low' => 'dry',
    'average' => 'average'
  }.freeze

  # Ordinal ranks for space matching. NOT derived from Space::*_MODIFIERS —
  # those values are schedule multipliers, and relying on hash order for
  # ranking is fragile.
  LIGHT_RANK = { 'low' => 0, 'medium' => 1, 'bright' => 2 }.freeze
  HUMIDITY_RANK = { 'dry' => 0, 'average' => 1, 'humid' => 2 }.freeze

  # Best first, so a tier's position is also how many conditions are off.
  FITS = 'fits'
  FIT_TIERS = [FITS, 'could_work', 'would_struggle'].freeze
  CONDITION_OK = 'ok'

  # The forms a species' plants are drawn in. Species::Shape decides which.
  SHAPES = %w[leafy trailing rosette strappy tree fern cactus bushy].freeze
  DEFAULT_SHAPE = 'leafy'

  STALE_AFTER = 7.days

  # A species stays stale while Perenual is failing, so without a pause every
  # open would spend another call from the daily quota.
  REFRESH_RETRY_AFTER = 1.hour
  POPULAR_CACHE_KEY = 'species:popular:v3'
  PERENUAL_SOURCE = 'perenual'
  PERENUAL_ID = /\A[1-9]\d{0,9}\z/
  POPULAR_LIMIT = 10
  SEARCH_LOCAL_LIMIT = 10
  SEARCH_RESULTS_LIMIT = 20

  # The `scope` that keeps a search to species we hold. The rate limit in
  # rack_attack.rb reads it too.
  LOCAL_SCOPE = 'local'

  # Perenual can leave these out of a later answer. A refresh keeps the old value.
  KEPT_WHEN_MISSING = %w[family plant_type].freeze

  pg_search_scope :search,
    against: [:common_name, :scientific_name],
    using: {
      tsearch: { prefix: true },
      trigram: {}
    }

  scope :popular, -> { where(popular: true) }

  validates :common_name, presence: true
  validates :watering_frequency_days, presence: true, numericality: { greater_than: 0 }
  validates :personality, presence: true

  # A Perenual refresh can change the base frequencies every plant of this
  # species is scheduled from. Plant only recalculates when its own species or
  # space changes, so it has to be told.
  after_update :reschedule_plants, if: -> { saved_change_to_watering_frequency_days? || saved_change_to_feeding_frequency_days? }
  after_save :log_unplaced_shape, if: :saved_change_to_scientific_name?

  def self.popular_payload
    Rails.cache.fetch(POPULAR_CACHE_KEY, expires_in: 1.hour) do
      popular.with_attached_image.order(:common_name).limit(POPULAR_LIMIT).as_json
    end
  end

  # { species_id => number of distinct users growing it }. One grouped query;
  # species grown by nobody are simply absent (callers treat missing as 0).
  def self.grower_counts
    Plant.joins(:space).group(:species_id).distinct.count('spaces.user_id')
  end

  # The browse grid: the local catalogue filtered and ranked by how many
  # people here grow each species. pet_safe is deliberately `= false`, not
  # `NOT poisonous_to_pets` — a NULL (unknown) species must never surface as
  # pet-safe. difficulty is a column; light is the derived suggested level,
  # so it filters in Ruby after load (the catalogue is small — revisit with
  # pagination when it isn't).
  def self.browse(pet_safe: false, difficulty: nil, light: nil)
    scope = with_attached_image
    scope = scope.where(poisonous_to_pets: false) if pet_safe
    scope = scope.where(difficulty: difficulty) if difficulty.present?

    species = scope.to_a
    species = species.select { |plant| Array(light).include?(plant.suggested_light_level) } if light.present?

    counts = grower_counts
    species.sort_by { |plant| [-(counts[plant.id] || 0), plant.common_name] }
  end

  # Counts per filter value over the whole local catalogue, for the chip
  # badges. pet_safe counts only the known-safe (false), never the unknowns.
  def self.browse_facets
    catalogue = all.to_a
    {
      pet_safe: catalogue.count { |plant| plant.poisonous_to_pets == false },
      difficulty: catalogue.group_by(&:difficulty).transform_values(&:size),
      light: catalogue.group_by(&:suggested_light_level).transform_values(&:size)
    }
  end

  # Group the browsable catalogue by which of the given spaces each species
  # suits (light + humidity). Reuses browse for filtering + grower ranking, so
  # species stay ranked within each group. A species can fit several spaces
  # and appears in each; a space with no matches stays as an empty group.
  def self.browse_grouped_by_spaces(spaces, **filters)
    ranked = browse(**filters)
    spaces.map { |space| { space: space, species: ranked.select { |species| fits_space?(species, space) } } }
  end

  def self.fits_space?(species, space)
    species.suitability_for(space)[:fit] == FITS
  end

  # Never calls Perenual, so it costs none of the daily quota.
  def self.search_local(query)
    return none if query.blank?

    search(query).with_attached_image.limit(SEARCH_LOCAL_LIMIT)
  end

  # Local catalogue matches first (they carry community data + link by id),
  # then Perenual results so a search reaches beyond what's cached — the
  # browse grid is intentionally the local set, but search spans the whole
  # Perenual library. Perenual entries already persisted locally are deduped
  # by external_id. Client errors degrade to just the local results (the
  # client returns [] on failure), and repeat queries hit its 24h cache.
  def self.search_with_api(query, client: PerenualClient.new)
    return [] if query.blank?

    local_results = search_local(query).to_a
    seen_external_ids = local_results.filter_map(&:external_id).to_set

    remote_results = client.search(query).reject { |result| seen_external_ids.include?(result['id'].to_s) }
    stored = where(source: PERENUAL_SOURCE, external_id: remote_results.map { |result| result['id'].to_s })
             .with_attached_image.index_by(&:external_id)
    perenual_results = remote_results.map { |result| stored[result['id'].to_s] || SpeciesSearchResult.new(result) }

    (local_results + perenual_results).first(SEARCH_RESULTS_LIMIT)
  end

  # The id goes into the URL Perenual is called with, so only a plain number
  # gets that far. Nil for anything else, and for a species nobody can describe.
  def self.find_or_fetch_from_api(perenual_id, client: PerenualClient.new)
    perenual_id = perenual_id.to_s
    return nil unless perenual_id.match?(PERENUAL_ID)

    existing = find_by(source: PERENUAL_SOURCE, external_id: perenual_id)
    return existing.refresh_if_stale!(client: client) if existing

    species = build_from_details(perenual_id, client) || build_from_summary(perenual_id, client)
    return nil unless species

    unless species.save
      Rails.logger.warn("Failed to save species from Perenual (ID: #{perenual_id}): #{species.errors.full_messages.join(', ')}")
      return nil
    end

    species
  end

  private_class_method def self.build_from_details(perenual_id, client)
    details = client.details(perenual_id)
    return nil unless details

    client.build_species(details).tap { |built| built.details_synced_at = Time.current }
  end

  # Every user sees a saved species, so its name and image come from our own
  # search of Perenual, never from the request.
  private_class_method def self.build_from_summary(perenual_id, client)
    summary = client.summary(perenual_id)
    return nil unless summary

    result = SpeciesSearchResult.new(summary)
    new(
      common_name: result.common_name,
      scientific_name: result.scientific_name,
      image_url: result.image_url,
      family: summary['family'].presence,
      source: PERENUAL_SOURCE,
      external_id: perenual_id,
      watering_frequency_days: 7,
      feeding_frequency_days: 30
    )
  end

  def refresh_if_stale!(client: PerenualClient.new)
    return self unless external_id.present? && stale_details?
    return self if Rails.cache.exist?(refresh_failed_key)

    details = client.details(external_id)
    if details.nil?
      Rails.cache.write(refresh_failed_key, true, expires_in: REFRESH_RETRY_AFTER)
      return self
    end

    fresh = client.build_species(details)
    refreshed = fresh.attributes.except('id', 'created_at', 'updated_at', 'popular', 'image_source_url')
    assign_attributes(refreshed.reject { |name, value| KEPT_WHEN_MISSING.include?(name) && value.blank? })
    self.details_synced_at = Time.current
    save ? self : tap { reload }
  end

  def stale_details?
    details_synced_at.nil? || details_synced_at < STALE_AFTER.ago
  end

  def suggested_light_level
    SUGGESTED_LIGHT_LEVEL[light_requirement] || 'medium'
  end

  def suggested_humidity_level
    SUGGESTED_HUMIDITY_LEVEL[humidity_preference] || 'average'
  end

  def shape
    matched_shape || DEFAULT_SHAPE
  end

  def suitability_across(spaces)
    spaces.map { |space| suitability_for(space) }
          .sort_by { |verdict| [FIT_TIERS.index(verdict[:fit]), verdict[:space].name.downcase] }
  end

  # Temperature is excluded: every species suggests 'average', so it can't
  # tell one room from another.
  def suitability_for(space)
    light = light_verdict(space)
    humidity = humidity_verdict(space)

    {
      space: space,
      fit: FIT_TIERS[[light, humidity].count { |verdict| verdict != CONDITION_OK }],
      light: light,
      humidity: humidity
    }
  end

  # Tri-state: true (known safe), false (known toxic), nil (unknown). The UI
  # renders nil as "Unknown" — never as a safety claim.
  def pet_safe
    return nil if poisonous_to_pets.nil?

    !poisonous_to_pets
  end

  # Anonymous, community-derived facts about this species — grower count,
  # how often people really water it, the light they keep it in, and how
  # well they keep up. Returns nil below the privacy floor. Cached 24h: an
  # encyclopedia tolerates day-old numbers.
  def community_stats
    Rails.cache.fetch("species:#{id}:community:v1", expires_in: 24.hours) { compute_community_stats }
  end

  # suggested_temperature_level is always 'average': temperature_min/max are
  # hardiness ranges, not ideal-spot temperatures, so they don't map onto
  # cool/average/warm. The user adjusts it.
  def as_json(options = {})
    payload = {
      id: id,
      common_name: common_name,
      scientific_name: scientific_name,
      watering_frequency_days: watering_frequency_days,
      feeding_frequency_days: feeding_frequency_days,
      light_requirement: light_requirement,
      humidity_preference: humidity_preference,
      temperature_min: temperature_min,
      temperature_max: temperature_max,
      toxicity: toxicity,
      pet_safe: pet_safe,
      difficulty: difficulty,
      growth_rate: growth_rate,
      personality: personality,
      shape: shape,
      popular: popular,
      description: description,
      care_tips: care_tips,
      image_url: display_image_url,
      suggested_light_level: suggested_light_level,
      suggested_temperature_level: 'average',
      suggested_humidity_level: suggested_humidity_level,
      plant_levels: Space.level_options
    }

    payload[:community] = community_stats if options[:community]
    payload
  end

  # More light than a species needs is fine; only too little counts against it.
  private def refresh_failed_key
    "species:#{id}:refresh_failed"
  end

  private def light_verdict(space)
    LIGHT_RANK[space.light_level] < LIGHT_RANK[suggested_light_level] ? 'too_dark' : CONDITION_OK
  end

  private def humidity_verdict(space)
    steps_above_need = HUMIDITY_RANK[space.humidity_level] - HUMIDITY_RANK[suggested_humidity_level]

    if steps_above_need > 1
      'too_humid'
    elsif steps_above_need < -1
      'too_dry'
    else
      CONDITION_OK
    end
  end

  private def matched_shape
    Species::Shape.match(scientific_name: scientific_name, plant_type: plant_type, family: family)
  end

  # The log is how a genus missing from Species::Shape gets noticed.
  private def log_unplaced_shape
    return if scientific_name.blank? || matched_shape

    Rails.logger.warn("No shape for species #{id} (#{scientific_name.inspect}, family #{family.inspect}): using #{DEFAULT_SHAPE}")
  end

  private def reschedule_plants
    plants.includes(:space, :species).find_each(&:recalculate_schedule!)
  end

  # The plants + their spaces are loaded once: grower_count and typical_light
  # read from them, and kept_on_schedule_pct needs Plant#water_status (which
  # lives on Plant, so it isn't reimplemented in SQL). The median interval is
  # the exception — computing it needs every watering log, so it runs in
  # Postgres rather than pulling all those rows into memory.
  private def compute_community_stats
    owned = plants.includes(:space).to_a
    grower_count = owned.map { |plant| plant.space.user_id }.uniq.size
    return nil if grower_count < COMMUNITY_MIN_GROWERS

    lights = owned.map { |plant| plant.space.light_level }

    {
      grower_count: grower_count,
      median_watering_days: median_watering_interval_days,
      typical_light: lights.tally.max_by { |_level, count| count }&.first,
      kept_on_schedule_pct: kept_on_schedule_pct(owned)
    }
  end

  # Median days between consecutive waterings across every grower, computed in
  # Postgres: LAG pairs each log with the previous one for its plant, and
  # percentile_cont takes the median gap — no care_log rows loaded into Ruby.
  # The figure is people's habit, so a gap counts only when a person watered at
  # both ends. Rain is dropped after the pairing: dropped before it, the gap
  # across a rainy day would read as one long one.
  private def median_watering_interval_days
    sql = ActiveRecord::Base.sanitize_sql_array([<<~SQL.squish, id, CareLog::WATERING])
      WITH gaps AS (
        SELECT EXTRACT(EPOCH FROM performed_at - LAG(performed_at) OVER plant_waterings) / 86400.0 AS gap_days,
               rain_day_id,
               LAG(rain_day_id) OVER plant_waterings AS previous_rain_day_id
        FROM care_logs
        WHERE plant_id IN (SELECT id FROM plants WHERE species_id = ?) AND care_type = ?
        WINDOW plant_waterings AS (PARTITION BY plant_id ORDER BY performed_at, id)
      )
      SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY gap_days) FROM gaps
      WHERE gap_days IS NOT NULL AND rain_day_id IS NULL AND previous_rain_day_id IS NULL
    SQL

    self.class.connection.select_value(sql)&.round
  end

  # "Keeping up" only means something for plants with a trackable status.
  # Plant#water_status returns :unknown when a plant has never been watered
  # — counting those as on-schedule (because :unknown != :overdue) would
  # inflate the number with plants nobody is actually caring for. Exclude
  # them from BOTH sides; nil when nothing is trackable.
  private def kept_on_schedule_pct(owned)
    tracked = owned.reject { |plant| plant.water_status == :unknown }
    return nil if tracked.empty?

    on_schedule = tracked.count { |plant| plant.water_status != :overdue }
    (100.0 * on_schedule / tracked.size).round
  end
end
