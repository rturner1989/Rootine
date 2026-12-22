# frozen_string_literal: true

require 'test_helper'

class JournalEntryTest < ActiveSupport::TestCase
  include ActionDispatch::TestProcess::FixtureFile
  include ActiveJob::TestHelper
  include ActionCable::TestHelper

  setup do
    @john = users(:john)
    @spike = plants(:spike)
  end

  test 'each kind is valid with the least it needs' do
    assert build('note', plant: nil, body: 'Heating came on.').valid?
    assert build('measurement', height_cm: 42.5).valid?
    assert build('measurement', new_leaves: 1).valid?
    %w[problem repotted cutting pruned treated].each { |kind| assert build(kind).valid?, kind }
  end

  test 'a note needs text, and only spaces is no text' do
    [nil, '', "  \n "].each do |body|
      assert_equal({ body: ["can't be blank"] }, errors_for('note', body: body))
    end
  end

  test 'a measurement needs a height or a new leaf' do
    assert_equal({ height_cm: ["can't be blank without a new leaf"] }, errors_for('measurement', body: 'Looked at it.'))
  end

  test 'every kind but a note needs a plant' do
    (JournalEntry::KINDS - ['note']).each do |kind|
      height = 10 if kind == 'measurement'
      assert_equal({ plant: ["can't be blank"] }, errors_for(kind, plant: nil, height_cm: height), kind)
    end
  end

  test 'an unknown or missing kind is refused' do
    ['water', 'rain', '', nil].each { |kind| assert_equal [:kind], errors_for(kind).keys }
  end

  test 'a height or leaf count is refused on any kind but a measurement' do
    (JournalEntry::KINDS - ['measurement']).each do |kind|
      errors = errors_for(kind, body: 'Text.', height_cm: 10, new_leaves: 1)

      assert_equal({ height_cm: ['is only for a measurement'], new_leaves: ['is only for a measurement'] }, errors, kind)
    end
  end

  test 'height runs from 0.1 to 999.9' do
    [0.1, 999.9, '42.5'].each { |height| assert build('measurement', height_cm: height).valid?, height }
    [0, -1, 1000, 'tall'].each { |height| assert_equal [:height_cm], errors_for('measurement', height_cm: height).keys, height }
  end

  test 'new leaves run from 1 to 99, whole numbers only' do
    [1, 99, '3'].each { |leaves| assert build('measurement', new_leaves: leaves).valid?, leaves }
    [0, -1, 100, 1.5, '2.5', 'two', 10**30].each do |leaves|
      assert_equal [:new_leaves], errors_for('measurement', new_leaves: leaves).keys, leaves
    end
  end

  test 'text runs to 2,000 characters' do
    assert build('note', body: 'a' * 2_000).valid?
    assert_equal [:body], errors_for('note', body: 'a' * 2_001).keys
  end

  test 'height leaves as a number' do
    entry = build('measurement', height_cm: '42.5')
    entry.save!

    assert_equal 42.5, JSON.parse(entry.reload.to_json)['height_cm']
  end

  test 'the photo is a plant photo at the time of the entry, whenever it is added' do
    entry = travel_to(3.days.ago) { build('problem').tap(&:save!) }
    entry.update!(image: fixture_image)

    photo = entry.reload.plant_photo
    assert_equal @spike, photo.plant
    assert_equal entry.created_at, photo.taken_at
  end

  test 'replacing the photo leaves one, with a new id, and removes the old file' do
    entry = create_with_photo
    old_photo = entry.plant_photo
    old_blob = old_photo.image.blob

    perform_enqueued_jobs(only: ActiveStorage::PurgeJob) { entry.update!(image: fixture_image) }

    assert_equal [entry.reload.plant_photo], PlantPhoto.where(journal_entry_id: entry.id).to_a
    assert_not_equal old_photo.id, entry.plant_photo.id
    assert_equal entry.created_at, entry.plant_photo.taken_at
    assert entry.plant_photo.image.blob.service.exist?(entry.plant_photo.image.key)
    assert_not ActiveStorage::Blob.exists?(old_blob.id)
    assert_not old_blob.service.exist?(old_blob.key)
  end

  test 'a rejected replacement changes nothing' do
    entry = create_with_photo(body: 'Brown tips.')
    old_photo = entry.plant_photo

    assert_no_enqueued_jobs(only: ActiveStorage::PurgeJob) do
      assert_no_difference -> { ActiveStorage::Blob.count } do
        assert_not entry.update(body: 'Worse.', image: fixture_file_upload('tiny.gif', 'image/jpeg'))
      end
    end

    assert_equal [:image], entry.errors.attribute_names
    entry = JournalEntry.find(entry.id)
    assert_equal 'Brown tips.', entry.body
    assert_equal old_photo, entry.plant_photo
    assert old_photo.image.blob.service.exist?(old_photo.image.key)
  end

  test 'a replacement that fails while saving keeps the old photo and the old text' do
    entry = create_with_photo(body: 'Brown tips.')
    old_photo = entry.plant_photo
    entry.assign_attributes(body: 'Worse.', image: fixture_image)
    entry.send(:new_photo).define_singleton_method(:save!) { |**| raise ActiveRecord::RecordNotSaved, 'refused' }

    assert_raises(ActiveRecord::RecordNotSaved) { entry.save }

    entry = JournalEntry.find(entry.id)
    assert_equal 'Brown tips.', entry.body
    assert_equal old_photo, entry.plant_photo
  end

  test 'a copy loaded before another replacement still leaves one photo' do
    entry = create_with_photo
    stale_copy = JournalEntry.find(entry.id).tap(&:plant_photo)
    entry.update!(image: fixture_image)

    stale_copy.update!(image: fixture_image)

    assert_equal [stale_copy.plant_photo], PlantPhoto.where(journal_entry: entry).to_a
  end

  test 'a file that fails to upload leaves the old photo' do
    entry = create_with_photo
    old_photo = entry.plant_photo
    service = ActiveStorage::Blob.service

    service.define_singleton_method(:upload) { |*, **| raise IOError }
    assert_raises(IOError) { entry.update!(image: fixture_image) }

    assert_equal old_photo, entry.reload.plant_photo
    assert service.exist?(old_photo.image.key)
  ensure
    service.singleton_class.remove_method(:upload)
  end

  test 'line breaks sent by a form count once' do
    body = "#{'a' * 999}\r\n#{'b' * 1000}"
    entry = build('note', plant: nil, body: body)

    assert entry.valid?
    assert_equal "#{'a' * 999}\n#{'b' * 1000}", entry.body
  end

  test 'a good image after a rejected one is saved' do
    entry = build('problem', image: fixture_file_upload('tiny.gif', 'image/jpeg'))
    assert_not entry.save

    entry.image = fixture_image

    assert entry.save
    assert entry.reload.plant_photo.image.attached?
  end

  test 'deleting an entry deletes its photo and file' do
    entry = create_with_photo

    assert_leaves_nothing_behind { entry.destroy! }
  end

  test 'deleting a photo leaves its entry' do
    entry = create_with_photo

    entry.plant_photo.destroy!

    assert_nil entry.reload.as_json[:photo_id]
    assert_nil entry.as_json[:image_url]
  end

  test 'deleting a plant deletes its entries, photos and files, and leaves the whole-house notes' do
    create_with_photo
    build('repotted').save!
    house_note = build('note', plant: nil, body: 'Heating came on.').tap(&:save!)

    assert_leaves_nothing_behind { @spike.destroy! }

    assert_equal [house_note], @john.journal_entries.reload.to_a
  end

  test 'deleting a plant works when its entries and photos are already loaded' do
    create_with_photo
    plant = Plant.includes(:plant_photos, journal_entries: :plant_photo).find(@spike.id)

    assert_leaves_nothing_behind { plant.destroy! }
  end

  test 'deleting an account deletes its entries, photos and files, whole-house notes included' do
    create_with_photo
    build('note', plant: nil, body: 'Heating came on.').save!

    assert_leaves_nothing_behind { @john.destroy! }

    assert_empty JournalEntry.where(user_id: @john.id)
  end

  test 'the kinds a person can pin are the optional entry kinds' do
    assert_same JournalEntry::OPTIONAL_KINDS, User::PINNABLE_ENTRY_KINDS
    assert_empty User::PINNABLE_ENTRY_KINDS - JournalEntry::KINDS
  end

  test 'creating and changing an entry each queue one milestone check, deleting queues none' do
    entry = build('measurement', height_cm: 42.5)
    check = ->(saved) { { event: :journal_entry_saved, user_id: @john.id, source_type: 'JournalEntry', source_id: saved.id } }

    assert_enqueued_jobs(1, only: CheckAchievementsJob) { entry.save! }
    assert_enqueued_with(job: CheckAchievementsJob, args: [check.call(entry)])
    assert_enqueued_jobs(1, only: CheckAchievementsJob) { entry.update!(new_leaves: 1) }
    assert_no_enqueued_jobs(only: CheckAchievementsJob) do
      assert_not entry.update(new_leaves: 100)
      entry.destroy!
    end
  end

  test 'a milestone earned by an entry shows in the bell, the toast and the plant journal' do
    @spike.achievements.destroy_all

    assert_broadcasts(AchievementsChannel.broadcasting_for(@john), 2) do
      perform_enqueued_jobs { build('measurement', new_leaves: 1).save! }
    end

    labels = ['First measurement of Spike', "Spike's first new leaf"]
    assert_equal ['📏 First measurement of Spike', "🍃 Spike's first new leaf"],
                 @john.notifications.order(:id).map(&:meta)
    rows = JournalStream.new(@john, plant_ids: [@spike.id], kinds: ['achievement']).entries
    assert_equal labels, rows.pluck(:label).sort
    assert_equal [@spike.id], rows.map { |row| row[:plant][:id] }.uniq
  end

  test 'with achievements muted a milestone is earned and toasted, with no bell row' do
    @john.update!(notify_achievements: false)

    assert_broadcasts(AchievementsChannel.broadcasting_for(@john), 1) do
      assert_no_difference('Noticed::Notification.count') do
        perform_enqueued_jobs { build('measurement', height_cm: 42.5).save! }
      end
    end

    assert_equal 'first_measurement', @spike.achievements.sole.kind
  end

  private def build(kind, plant: @spike, **)
    @john.journal_entries.new(kind: kind, plant: plant, **)
  end

  private def errors_for(kind, **)
    build(kind, **).tap(&:validate).errors.to_hash
  end

  private def create_with_photo(**)
    build('problem', image: fixture_image, **).tap(&:save!)
  end

  private def assert_leaves_nothing_behind(&)
    blobs = ActiveStorage::Blob.all.to_a
    assert_not_empty blobs

    perform_enqueued_jobs(only: ActiveStorage::PurgeJob, &)

    assert_equal 0, PlantPhoto.count
    assert_equal 0, ActiveStorage::Attachment.count
    assert_equal 0, ActiveStorage::Blob.count
    assert(blobs.none? { |blob| blob.service.exist?(blob.key) })
  end

  private def fixture_image
    fixture_file_upload('test_plant.jpg', 'image/jpeg')
  end
end
