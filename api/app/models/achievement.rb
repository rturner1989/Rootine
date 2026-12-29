# frozen_string_literal: true

# Earn-once unlock — PlayStation-trophy / Steam-achievement style.
# Distinct from notifications (transient) and goals (in-progress).
#
# The catalogue of every achievement kind lives in AchievementCatalogue.
# Adding a new achievement = ONE entry in that module. Plant, CareLog,
# JournalEntry and the sweeper just call Achievement.check_triggers
# (directly or via CheckAchievementsJob) with an event name; the
# dispatcher matches kinds to the event and unlocks whatever conditions
# are met.
#
# Forward-compatible with later reward kinds (login rewards, streak
# rewards, quest unlocks).
# == Schema Information
#
# Table name: achievements
#
#  id          :bigint           not null, primary key
#  earned_at   :datetime         not null
#  kind        :string           not null
#  metadata    :jsonb            not null
#  milestone   :integer
#  seen_at     :datetime
#  source_type :string
#  created_at  :datetime         not null
#  updated_at  :datetime         not null
#  source_id   :bigint
#  user_id     :bigint           not null
#
# Indexes
#
#  index_achievements_on_earned_at                   (earned_at)
#  index_achievements_on_source_type_and_source_id   (source_type,source_id)
#  index_achievements_on_user_id                     (user_id)
#  index_achievements_on_user_id_and_seen_at         (user_id,seen_at)
#  index_achievements_on_user_kind_source_milestone  (user_id,kind,source_type,source_id,milestone) UNIQUE NULLS NOT DISTINCT
#
# Foreign Keys
#
#  fk_rails_...  (user_id => users.id)
#
class Achievement < ApplicationRecord
  belongs_to :user
  belongs_to :source, polymorphic: true, optional: true

  scope :recent, -> { order(earned_at: :desc, id: :desc) }
  scope :unseen_splash, -> {
    where(seen_at: nil, kind: AchievementCatalogue.with_surface(:splash).keys)
  }

  validates :kind, presence: true, inclusion: { in: AchievementCatalogue.kinds }
  validates :earned_at, presence: true
  # Uniqueness is enforced at the DB level via the
  # index_achievements_on_user_kind_source_milestone UNIQUE NULLS NOT DISTINCT
  # constraint. unlock! handles the race by rescuing RecordNotUnique
  # and re-fetching the existing row.

  # Saved with the achievement, while unlock! still holds the source, so a
  # plant's delete takes both.
  after_create :notify_user
  after_create_commit :broadcast_unlock

  # Idempotent unlock — repeat calls for the same (user, kind, source,
  # milestone) are no-ops. Returns the Achievement (newly-created or existing),
  # or nil when the source is gone. Nothing in the database ties a row to its
  # source, so the lock is what stops one landing just after a plant's delete.
  # The DB-level unique constraint catches the race when two callsites
  # try to unlock the same kind concurrently.
  def self.unlock!(user:, kind:, source: nil, milestone: nil, metadata: {})
    source_type = source ? source.class.base_class.name : nil
    attrs = { user: user, kind: kind.to_s, source_type: source_type, source_id: source&.id, milestone: milestone }

    transaction do
      next if source && source.class.lock.where(id: source.id).pick(:id).nil?

      find_or_initialize_by(attrs).tap do |record|
        record.update!(earned_at: Time.current, metadata: metadata.deep_stringify_keys) if record.new_record?
      end
    end
  rescue ActiveRecord::RecordNotUnique
    find_by(attrs)
  end

  # The one dispatcher. Callsites pass an event name + user (+ optional
  # source), inline or through CheckAchievementsJob, and every catalogue
  # kind whose trigger_event matches is evaluated. Already-earned keys are
  # loaded once and skipped before their condition runs, so a repeat event
  # costs one pluck rather than a condition query per kind.
  def self.check_triggers(event:, user:, source: nil)
    definitions = AchievementCatalogue.with_event(event.to_sym)
    return if definitions.empty?

    earned = user.achievements.pluck(:kind, :source_type, :source_id, :milestone).to_set

    definitions.each do |kind, definition|
      # Deleted before the job ran, so there is nothing to mark.
      next if definition[:source_for] && source.nil?

      kind_source = definition[:source_for]&.call(source)
      milestone = definition[:milestone_for]&.call(source)
      kind_source_type = kind_source ? kind_source.class.base_class.name : nil
      next if earned.include?([kind, kind_source_type, kind_source&.id, milestone])
      next unless definition[:condition].call(user, source)

      metadata = definition[:metadata_for]&.call(user, source) || {}
      unlock!(user: user, kind: kind, source: kind_source, milestone: milestone, metadata: metadata)
    end
  end

  def surface
    (AchievementCatalogue.find(kind)&.dig(:surface) || :toast).to_sym
  end

  def mark_seen!
    return if seen_at.present?

    # rubocop:disable-next Rails/SkipsModelValidations -- only seen_at changes; uniqueness validator on user+kind+source would fire needlessly
    update_columns(seen_at: Time.current)
  end

  def label
    raw = AchievementCatalogue.find(kind)&.dig(:label)
    raw.respond_to?(:call) ? raw.call(metadata) : raw.to_s
  end

  def emoji
    AchievementCatalogue.find(kind)&.dig(:emoji) || '★'
  end

  def as_json(_options = {})
    {
      id: id,
      kind: kind,
      label: label,
      emoji: emoji,
      earned_at: earned_at,
      seen_at: seen_at,
      metadata: metadata,
      plant_id: plant_id
    }
  end

  # Plant anniversaries, first measurement and first new leaf store the plant
  # itself as their source; every other kind has none, or a different one.
  def plant_id
    source_id if source_type == Plant.name
  end

  # Broadcasts the unlock to the user's AchievementsChannel stream for
  # toast-surface kinds. Splash-surface kinds (login_streak_*) skip the
  # broadcast — the cable subscription isn't ready yet at login time, so
  # the client picks them up via the unseen-splash queue on mount.
  private def broadcast_unlock
    return unless surface == :toast

    AchievementsChannel.broadcast_to(user, as_json)
  end

  # Single Notifier for every achievement kind — reads label/emoji from
  # the Achievement record itself. Catalogue entries set
  # `notifier: :achievement` to opt into a Notification record (durable,
  # bell badge, drawer); nil keeps it cable-broadcast-only.
  # The user preference gates the inbox only — `broadcast_unlock` still
  # fires, so opting out silences the bell without taking away the
  # in-app toast that confirms the unlock as it happens.
  private def notify_user
    return unless AchievementCatalogue.find(kind)&.dig(:notifier) == :achievement
    return unless user.notify_achievements?

    AchievementNotifier.with(
      record: source,
      achievement_id: id,
      label: label,
      emoji: emoji
    ).deliver(user)
  end
end
