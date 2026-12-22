# frozen_string_literal: true

# Source-of-truth registry for every achievement kind PlantCare knows
# about. Adding a new achievement: append one entry below. Removing:
# delete the entry (existing earned rows survive — kind validation is
# soft once the row exists).
#
# Each entry declares:
#   :emoji          — display glyph
#   :label          — string OR lambda(metadata) returning a string
#   :notifier       — symbol picking which Notifier (if any) fires on
#                     unlock; nil means silent (no notification)
#   :trigger_event  — one of the event constants below, matching what
#                     callsites pass to Achievement.check_triggers(event:)
#   :condition      — lambda(user, source) → boolean. Decides whether
#                     unlock! fires for this user/source combo.
#   :source_for     — optional lambda(source) → ActiveRecord. When the
#                     achievement is per-source (e.g. plant_anniversary
#                     on a specific plant) this lifts the source from
#                     whatever the dispatcher passes. Defaults to nil
#                     (global achievement). A kind with one is skipped
#                     when the source is gone, so its lambdas always get one.
#   :metadata_for   — optional lambda(user, source) → Hash. Extra data
#                     baked into the Achievement row (e.g. day_count,
#                     plant_nickname snapshots).
#   :milestone_for  — optional lambda(source) → Integer. For kinds a source
#                     earns more than once; the milestone joins the unique
#                     key, so each one unlocks (and notifies) separately.
#   :surface        — :toast (default) cable-broadcasts on unlock for
#                     live in-app feedback. :splash skips the broadcast
#                     and is rendered by the client on next mount via
#                     the unseen-splash queue (login achievements,
#                     where the cable subscription isn't ready yet).
#
# The human-readable catalogue lives in docs/tech-design-docs/v2/2026-12-17-achievements.md.
module AchievementCatalogue
  PLANT_CREATED = :plant_created
  CARE_LOGGED = :care_logged
  USER_LOGGED_IN = :user_logged_in
  DAILY_SWEEP = :daily_sweep
  JOURNAL_ENTRY_SAVED = :journal_entry_saved

  KINDS = {
    'first_plant' => {
      emoji: '🌱',
      label: 'First plant added',
      notifier: :achievement,
      trigger_event: PLANT_CREATED,
      condition: ->(user, _source) { user.plants.exists? }
    },

    'plant_anniversary' => {
      emoji: '🏆',
      label: ->(metadata) {
        days = metadata['day_count'] || metadata[:day_count]
        years = metadata['years'] || metadata[:years]
        nickname = metadata['plant_nickname'] || metadata[:plant_nickname]
        span = years ? "#{years} #{'year'.pluralize(years)}" : "#{days} days"
        "#{span} with #{nickname}"
      },
      notifier: :achievement,
      trigger_event: DAILY_SWEEP,
      condition: ->(_user, plant) { plant.anniversary.present? },
      source_for: ->(plant) { plant },
      milestone_for: ->(plant) { plant.anniversary&.dig(:day_count) },
      metadata_for: ->(_user, plant) { plant.anniversary.merge(plant_nickname: plant.nickname) }
    },

    'first_measurement' => {
      emoji: '📏',
      label: ->(metadata) { "First measurement of #{metadata['plant_nickname']}" },
      notifier: :achievement,
      trigger_event: JOURNAL_ENTRY_SAVED,
      condition: ->(_user, entry) { entry.measurement? },
      source_for: ->(entry) { entry.plant },
      metadata_for: ->(_user, entry) { { plant_nickname: entry.plant.nickname } }
    },

    'first_new_leaf' => {
      emoji: '🍃',
      label: ->(metadata) { "#{metadata['plant_nickname']}'s first new leaf" },
      notifier: :achievement,
      trigger_event: JOURNAL_ENTRY_SAVED,
      condition: ->(_user, entry) { entry.new_leaves.present? },
      source_for: ->(entry) { entry.plant },
      metadata_for: ->(_user, entry) { { plant_nickname: entry.plant.nickname } }
    },

    'first_care_log' => {
      emoji: '💧',
      label: 'First care logged',
      notifier: :achievement,
      trigger_event: CARE_LOGGED,
      condition: ->(user, _source) { user.care_logs_count >= 1 }
    },

    'care_streak_7' => {
      emoji: '🔥',
      label: '7-day care streak',
      notifier: :achievement,
      trigger_event: CARE_LOGGED,
      condition: ->(user, _source) { user.current_care_streak_days >= 7 }
    },

    'care_streak_30' => {
      emoji: '🔥',
      label: '30-day care streak',
      notifier: :achievement,
      trigger_event: CARE_LOGGED,
      condition: ->(user, _source) { user.current_care_streak_days >= 30 }
    },

    'login_streak_7' => {
      emoji: '⭐',
      label: '7-day visit streak',
      notifier: :achievement,
      surface: :splash,
      trigger_event: USER_LOGGED_IN,
      condition: ->(user, _source) { user.current_login_streak_days >= 7 }
    },

    'login_streak_30' => {
      emoji: '⭐',
      label: '30-day visit streak',
      notifier: :achievement,
      surface: :splash,
      trigger_event: USER_LOGGED_IN,
      condition: ->(user, _source) { user.current_login_streak_days >= 30 }
    }
  }.freeze

  def self.find(kind)
    KINDS[kind.to_s]
  end

  def self.kinds
    KINDS.keys
  end

  def self.with_event(event)
    KINDS.select { |_, definition| definition[:trigger_event] == event }
  end

  def self.with_surface(surface)
    KINDS.select { |_, definition| (definition[:surface] || :toast) == surface }
  end
end
