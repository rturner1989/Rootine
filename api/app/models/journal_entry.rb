# frozen_string_literal: true

# == Schema Information
#
# Table name: journal_entries
#
#  id         :bigint           not null, primary key
#  body       :text
#  height_cm  :decimal(5, 1)
#  kind       :string           not null
#  new_leaves :integer
#  created_at :datetime         not null
#  updated_at :datetime         not null
#  plant_id   :bigint
#  user_id    :bigint           not null
#
# Indexes
#
#  index_journal_entries_on_plant_id_and_created_at  (plant_id,created_at)
#  index_journal_entries_on_user_id_and_created_at   (user_id,created_at)
#
# Foreign Keys
#
#  fk_rails_...  (plant_id => plants.id)
#  fk_rails_...  (user_id => users.id)
#
class JournalEntry < ApplicationRecord
  belongs_to :user
  belongs_to :plant, optional: true
  has_one :plant_photo, dependent: :destroy

  NOTE = 'note'
  MEASUREMENT = 'measurement'
  PROBLEM = 'problem'
  OPTIONAL_KINDS = %w[repotted cutting pruned treated].freeze
  KINDS = [NOTE, MEASUREMENT, PROBLEM, *OPTIONAL_KINDS].freeze
  BODY_MAX_LENGTH = 2_000
  HEIGHT_CM_RANGE = (0.1..999.9)
  NEW_LEAVES_RANGE = (1..99)

  attr_reader :image

  # A form sent with a photo turns each line break into two characters, which
  # would count against the limit.
  normalizes :body, with: ->(body) { body.gsub("\r\n", "\n").presence }

  validates :kind, inclusion: { in: KINDS }
  validates :plant, presence: true, unless: :note?
  validates :body, presence: true, if: :note?
  validates :body, length: { maximum: BODY_MAX_LENGTH }
  validates :height_cm, :new_leaves, absence: true, unless: :measurement?
  validates :height_cm, presence: { message: :blank_without_new_leaf }, if: -> { measurement? && new_leaves.nil? }
  validates :height_cm, numericality: { in: HEIGHT_CM_RANGE }, allow_nil: true, if: :measurement?
  validates :new_leaves, numericality: { only_integer: true, in: NEW_LEAVES_RANGE }, allow_nil: true, if: :measurement?
  validate :image_must_make_a_photo, if: :image

  after_save :replace_photo, if: :image
  after_save_commit :check_growth_achievements

  # Held here, not handed to the association: build_plant_photo and
  # plant_photo= delete the current photo at once, before the new image has
  # been checked.
  def image=(upload)
    @image = upload.presence
    @new_photo = nil
  end

  def note?
    kind == NOTE
  end

  def measurement?
    kind == MEASUREMENT
  end

  def as_json(_options = {})
    {
      id: "entry-#{id}",
      entry_id: id,
      kind: kind,
      occurred_at: created_at,
      plant: plant&.journal_summary,
      body: body,
      height_cm: height_cm&.to_f,
      new_leaves: new_leaves,
      image_url: plant_photo&.image_url,
      photo_id: plant_photo&.id
    }
  end

  private def new_photo
    @new_photo ||= PlantPhoto.new(plant: plant, image: image)
  end

  # Active Storage reads a string as the signed id of a stored file, and
  # raises on any other.
  private def image_must_make_a_photo
    return errors.add(:image, :needs_plant) unless plant
    return errors.add(:image, :invalid) if image.is_a?(String)

    new_photo.validate
    new_photo.errors.where(:image).each { |error| errors.import(error) }
  end

  # Runs inside the entry's own transaction, so a failure here undoes both.
  # Active Storage would upload only after the commit, when a failure could no
  # longer bring the old photo back, so the file goes up first. The lock makes a
  # second replacement wait and then find the first one's photo.
  private def replace_photo
    self.class.lock.find(id)
    new_photo.image = ActiveStorage::Blob.create_and_upload!(
      io: image.open, filename: image.original_filename, content_type: image.content_type
    )
    reload_plant_photo&.destroy!
    new_photo.update!(journal_entry: self, taken_at: created_at)
    self.image = nil
  end

  private def check_growth_achievements
    CheckAchievementsJob.perform_later(
      event: AchievementCatalogue::JOURNAL_ENTRY_SAVED,
      user_id: user_id,
      source_type: JournalEntry.name,
      source_id: id
    )
  end
end
