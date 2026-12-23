# frozen_string_literal: true

require 'test_helper'

# rubocop:disable-next Rails/SkipsModelValidations -- update_columns seeds calculated schedule values directly so tests don't have to round-trip through Plant#calculate_schedule
class PlantTest < ActiveSupport::TestCase
  include ActiveJob::TestHelper
  include ActionDispatch::TestProcess::FixtureFile

  setup do
    @space = spaces(:living_room)
    @species = species(:monstera)
  end

  test 'valid plant' do
    plant = @space.plants.new(nickname: 'Test Plant', species: @species)
    assert plant.valid?
  end

  test 'photo is the latest by the date it was taken, whichever was added first' do
    plant = plants(:sir_plantalot)
    latest = add_photo(plant, taken_at: 1.day.ago)
    add_photo(plant, taken_at: 1.week.ago)

    assert_equal({ source: 'own', url: latest.thumbnail_proxy_path }, plant.reload.photo)
    assert_match %r{\A/rails/active_storage/representations/proxy/}, plant.photo[:url]
  end

  test 'photos taken at the same moment go to the newer one, and deleting it brings back the other' do
    plant = plants(:sir_plantalot)
    taken_at = 1.day.ago.change(usec: 0)
    first = add_photo(plant, taken_at: taken_at)
    second = add_photo(plant, taken_at: taken_at)
    assert_equal second, plant.reload.latest_photo

    second.destroy!
    assert_equal first, plant.reload.latest_photo
  end

  test 'a plant with no photo of its own carries its species picture' do
    plant = plants(:sir_plantalot)
    @species.update_column(:image_url, 'https://perenual.com/monstera.jpg')
    assert_equal({ source: 'species', url: 'https://perenual.com/monstera.jpg' }, plant.reload.photo)

    @species.image.attach(fixture_image)
    assert_equal({ source: 'species', url: @species.thumbnail_proxy_path }, plant.reload.photo)
    assert_match %r{/representations/proxy/}, plant.photo[:url]
  end

  test 'photo is null with no picture anywhere, and with no species' do
    plant = plants(:sir_plantalot)
    assert_nil plant.photo

    plant.update!(species: nil)
    assert_nil plant.as_json[:photo]
  end

  test 'a photo of a type that cannot be resized is served whole' do
    plant = plants(:sir_plantalot)
    photo = add_photo(plant, taken_at: 1.day.ago)
    photo.image.blob.update_column(:content_type, 'image/svg+xml')

    assert_equal({ source: 'own', url: photo.reload.image_url }, plant.reload.photo)
    assert_match %r{/blobs/proxy/}, plant.photo[:url]
  end

  test 'loading a list reads one photo per plant' do
    2.times { |day| add_photo(plants(:sir_plantalot), taken_at: (day + 1).days.ago) }

    assert_queries_match(/DISTINCT ON \(plant_photos.plant_id\)/, count: 1) do
      users(:john).plants.with_display_records.map(&:photo)
    end
  end

  test 'requires nickname' do
    plant = @space.plants.new(nickname: '', species: @species)
    assert_not plant.valid?
    assert_includes plant.errors[:nickname], "can't be blank"
  end

  test 'rejects future-dated last_watered_at' do
    plant = @space.plants.new(nickname: 'Time Traveller', species: @species, last_watered_at: 1.day.from_now)
    assert_not plant.valid?
    assert plant.errors[:last_watered_at].any?
  end

  test 'rejects last_watered_at older than 12 months' do
    plant = @space.plants.new(nickname: 'Ancient', species: @species, last_watered_at: 13.months.ago)
    assert_not plant.valid?
    assert plant.errors[:last_watered_at].any?
  end

  test 'rejects future-dated last_fed_at' do
    plant = @space.plants.new(nickname: 'Future Feed', species: @species, last_fed_at: 1.day.from_now)
    assert_not plant.valid?
    assert plant.errors[:last_fed_at].any?
  end

  test 'rejects last_fed_at older than 12 months' do
    plant = @space.plants.new(nickname: 'Stale Feed', species: @species, last_fed_at: 13.months.ago)
    assert_not plant.valid?
    assert plant.errors[:last_fed_at].any?
  end

  test 'rejects a future acquired_at' do
    plant = @space.plants.new(nickname: 'Not Yet', species: @species, acquired_at: Date.current + 1)

    assert_not plant.valid?
    assert_includes plant.errors[:acquired_at], "can't be in the future"
  end

  test 'accepts an acquired_at of today, years ago, or none' do
    [Date.current, 5.years.ago.to_date, nil].each do |acquired_at|
      plant = @space.plants.new(nickname: 'Old Friend', species: @species, acquired_at: acquired_at)

      assert plant.valid?, "expected acquired_at #{acquired_at.inspect} to be valid"
    end
  end

  test 'accepts nil last_fed_at (non-feeding species)' do
    plant = @space.plants.new(nickname: 'Cactus Like', species: @species, last_fed_at: nil)
    assert plant.valid?
  end

  test 'calculates schedule on create when species is set' do
    plant = @space.plants.create!(nickname: 'New Plant', species: @species)

    assert plant.calculated_watering_days.present?
    assert plant.calculated_feeding_days.present?
  end

  test 'schedule uses species base frequency for average conditions' do
    @space.update!(light_level: 'medium', temperature_level: 'average', humidity_level: 'average')
    plant = @space.plants.create!(nickname: 'Average Plant', species: @species)

    assert_equal @species.watering_frequency_days, plant.calculated_watering_days
    assert_equal @species.feeding_frequency_days, plant.calculated_feeding_days
  end

  test 'bright and warm space reduces watering interval' do
    @space.update!(light_level: 'bright', temperature_level: 'warm', humidity_level: 'average')
    plant = @space.plants.create!(nickname: 'Sunny Plant', species: @species)

    assert plant.calculated_watering_days < @species.watering_frequency_days
  end

  test 'low light and cool space increases watering interval' do
    @space.update!(light_level: 'low', temperature_level: 'cool', humidity_level: 'average')
    plant = @space.plants.create!(nickname: 'Shady Plant', species: @species)

    assert plant.calculated_watering_days > @species.watering_frequency_days
  end

  test 'recalculates schedule when its space env changes' do
    @space.update!(light_level: 'medium', temperature_level: 'average', humidity_level: 'average')
    plant = @space.plants.create!(nickname: 'Test Plant', species: @species)
    original_days = plant.calculated_watering_days

    @space.update!(light_level: 'bright', temperature_level: 'warm')

    assert_not_equal original_days, plant.reload.calculated_watering_days
  end

  test 'recalculates schedule when plant moves to a different space' do
    @space.update!(light_level: 'medium', temperature_level: 'average', humidity_level: 'average')
    other_space = current_user.spaces.create!(
      name: 'Sunroom',
      category: 'indoor',
      light_level: 'bright',
      temperature_level: 'warm',
      humidity_level: 'dry'
    )

    plant = @space.plants.create!(nickname: 'Mover', species: @species)
    original_days = plant.calculated_watering_days

    plant.update!(space: other_space)

    assert_not_equal original_days, plant.calculated_watering_days
  end

  test 'does not recalculate when unrelated fields change' do
    plant = @space.plants.create!(nickname: 'Test Plant', species: @species)
    original_days = plant.calculated_watering_days

    plant.update!(nickname: 'Renamed Plant')

    assert_equal original_days, plant.calculated_watering_days
  end

  test 'water_status returns overdue when past due' do
    plant = plants(:wilty)
    assert_equal :overdue, plant.water_status
  end

  test 'water_status returns healthy when recently watered' do
    plant = plants(:sir_plantalot)
    assert_equal :healthy, plant.water_status
  end

  test 'water_status returns due_soon within 2 days' do
    plant = @space.plants.create!(
      nickname: 'Soon Plant',
      species: @species,
      calculated_watering_days: 7,
      last_watered_at: 6.days.ago
    )

    assert_equal :due_soon, plant.water_status
  end

  test 'water_status returns unknown without watering data' do
    plant = @space.plants.new(nickname: 'New Plant')
    assert_equal :unknown, plant.water_status
  end

  test 'feed_status returns overdue when past due' do
    plant = plants(:wilty)
    assert_equal :overdue, plant.feed_status
  end

  test 'days_until_water calculates correctly' do
    plant = plants(:sir_plantalot)
    assert_equal 4, plant.days_until_water
  end

  test 'species is optional' do
    plant = @space.plants.new(nickname: 'Mystery Plant')
    assert plant.valid?
  end

  test 'never calculates less than 1 day' do
    fast_species = Species.create!(common_name: 'Fast Fern', watering_frequency_days: 2, personality: 'needy')
    @space.update!(light_level: 'bright', temperature_level: 'warm', humidity_level: 'dry')
    plant = @space.plants.create!(nickname: 'Fast Plant', species: fast_species)

    assert plant.calculated_watering_days >= 1
  end

  test 'create unlocks first_plant achievement (idempotent across plants)' do
    user = User.create!(email: 'first-plant@test.com', name: 'FP', password: 'greenthumb99')
    space = user.spaces.create!(name: 'Office', light_level: 'medium', temperature_level: 'average', humidity_level: 'average')

    perform_enqueued_jobs do
      space.plants.create!(nickname: 'Number 1', species: @species)
    end
    assert_equal 1, user.achievements.where(kind: 'first_plant').count

    perform_enqueued_jobs do
      space.plants.create!(nickname: 'Number 2', species: @species)
    end
    assert_equal 1, user.achievements.where(kind: 'first_plant').count
  end

  test 'tasks_on returns water + feed tasks due on or before the date' do
    plant = @space.plants.create!(nickname: 'Wilty', species: @species, last_watered_at: 10.days.ago, last_fed_at: 60.days.ago)
    plant.update_columns(calculated_watering_days: 7, calculated_feeding_days: 30)

    tasks = plant.tasks_on(Date.current)
    kinds = tasks.pluck(:kind)
    assert_includes kinds, 'water'
    assert_includes kinds, 'feed'
  end

  test 'water_due_on? holds from the next water date onwards, and feed_due_on? is false with no feed schedule' do
    plant = @space.plants.create!(nickname: 'Steady', species: @species, last_watered_at: 2.days.ago)
    plant.update_columns(calculated_watering_days: 7, calculated_feeding_days: nil, last_fed_at: nil)

    assert_not plant.water_due_on?(plant.next_water_on - 1.day)
    assert plant.water_due_on?(plant.next_water_on)
    assert plant.water_due_on?(plant.next_water_on + 3.days)
    assert_not plant.feed_due_on?(Date.current + 1.year)
  end

  test 'tasks_on returns empty array when nothing due yet' do
    plant = @space.plants.create!(nickname: 'Fresh', species: @species, last_watered_at: 1.hour.ago, last_fed_at: 1.hour.ago)
    plant.update_columns(calculated_watering_days: 7, calculated_feeding_days: 30)

    assert_empty plant.tasks_on(Date.current)
  end

  test 'tasks_on labels overdue with day count' do
    plant = @space.plants.create!(nickname: 'Late', species: @species, last_watered_at: 10.days.ago)
    plant.update_columns(calculated_watering_days: 7, calculated_feeding_days: nil, last_fed_at: nil)

    water_task = plant.tasks_on(Date.current).find { |task| task[:kind] == 'water' }
    assert_equal 'overdue', water_task[:due_state]
    assert_match(/days overdue/, water_task[:due_label])
  end

  test 'tasks_on labels due_today when due_on equals target date' do
    plant = @space.plants.create!(nickname: 'Right Time', species: @species, last_watered_at: 7.days.ago)
    plant.update_columns(calculated_watering_days: 7, calculated_feeding_days: nil, last_fed_at: nil)

    water_task = plant.tasks_on(Date.current).find { |task| task[:kind] == 'water' }
    assert_equal 'due_today', water_task[:due_state]
    assert_equal 'Due today', water_task[:due_label]
  end

  test 'tasks_on a future day marks what comes due by then as scheduled, not due today' do
    travel_to Time.zone.local(2026, 5, 6, 9) do
      plant = @space.plants.create!(nickname: 'Ahead', species: @species, last_watered_at: Time.zone.local(2026, 5, 4, 9))
      plant.update_columns(calculated_watering_days: 4, calculated_feeding_days: nil, last_fed_at: nil)

      water_task = plant.tasks_on(Date.new(2026, 5, 8)).find { |task| task[:kind] == 'water' }
      assert_equal 'scheduled', water_task[:due_state]
      assert_equal 'Due Fri 8 May', water_task[:due_label]
    end
  end

  test 'tasks_on a future day still calls a task due today due today' do
    plant = @space.plants.create!(nickname: 'Now', species: @species, last_watered_at: 7.days.ago)
    plant.update_columns(calculated_watering_days: 7, calculated_feeding_days: nil, last_fed_at: nil)

    water_task = plant.tasks_on(Date.current + 3).find { |task| task[:kind] == 'water' }
    assert_equal 'due_today', water_task[:due_state]
    assert_equal 'Due today', water_task[:due_label]
  end

  test 'anniversary is the latest milestone reached, counted from acquired_at' do
    plant = @space.plants.create!(nickname: 'Old Faithful', species: @species, acquired_at: Date.new(2024, 2, 29))

    assert_nil plant.anniversary(on: Date.new(2024, 3, 29))
    assert_equal({ day_count: 30 }, plant.anniversary(on: Date.new(2024, 3, 30)))
    assert_equal({ day_count: 30 }, plant.anniversary(on: Date.new(2024, 6, 1)))
    assert_equal({ day_count: 100 }, plant.anniversary(on: Date.new(2024, 6, 8)))
    assert_equal({ day_count: 365, years: 1 }, plant.anniversary(on: Date.new(2025, 2, 28)))
    assert_equal({ day_count: 1461, years: 4 }, plant.anniversary(on: Date.new(2028, 3, 5)))
  end

  test 'anniversary falls back to created_at without an acquired_at' do
    plant = @space.plants.create!(nickname: 'Newcomer', species: @species)
    plant.update_columns(created_at: Time.zone.local(2026, 1, 1, 9))

    assert_equal({ day_count: 30 }, plant.anniversary(on: Date.new(2026, 1, 31)))
  end

  test 'destroying a plant cascades to its per-plant achievements' do
    plant = @space.plants.create!(nickname: 'Cascading Charlie', species: @species)
    Achievement.unlock!(user: current_user, kind: 'plant_anniversary', source: plant, metadata: { day_count: 30 })

    assert_difference -> { Achievement.where(source_type: 'Plant', source_id: plant.id).count }, -1 do
      plant.destroy!
    end
  end

  test 'destroying a plant destroys its achievement notification' do
    plant = @space.plants.create!(nickname: 'Milestone Mo', species: @species)
    Achievement.unlock!(user: current_user, kind: 'plant_anniversary', source: plant, metadata: { day_count: 30 })
    unlocked = current_user.notifications.joins(:event)
                           .find_by!(noticed_events: { type: 'AchievementNotifier', record_id: plant.id })

    plant.destroy!

    assert_not Noticed::Event.exists?(unlocked.event_id)
    assert_not Noticed::Notification.exists?(unlocked.id)
  end

  test 'destroying a plant leaves user-milestone achievements intact' do
    plant = @space.plants.create!(nickname: 'Solo', species: @species)
    # plant_created event triggers first_plant unlock; the source on the
    # Achievement row stays nil because first_plant declares no source_for.
    user_milestone_count = Achievement.where(user: current_user, source_type: nil).count

    plant.destroy!

    assert_equal user_milestone_count, Achievement.where(user: current_user, source_type: nil).count
  end

  test 'care_due_between projects a recurring upcoming cadence' do
    plant = scheduled_plant(last_watered_at: 4.days.ago, every: 7) # next due in 3 days

    due = plant.care_due_between('water', Date.current, Date.current + 30)

    assert_equal [3, 10, 17, 24].map { |offset| Date.current + offset }, due.pluck(:date)
    assert(due.all? { |entry| entry[:state] == 'scheduled' })
  end

  test 'care_due_between marks the due-today date and recurs from it' do
    plant = scheduled_plant(last_watered_at: 7.days.ago, every: 7)

    due = plant.care_due_between('water', Date.current, Date.current + 14)

    assert_equal Date.current, due.first[:date]
    assert_equal 'due_today', due.first[:state]
  end

  test 'care_due_between surfaces overdue on today, carrying the missed due date for the trail' do
    plant = scheduled_plant(last_watered_at: 10.days.ago, every: 7) # was due 3 days ago

    due = plant.care_due_between('water', Date.current - 10, Date.current + 10)

    assert_equal [{ date: Date.current, state: 'overdue', overdue_since: Date.current - 3 }], due
  end

  test 'care_due_between still surfaces overdue on today when the due date is weeks off-screen' do
    plant = scheduled_plant(last_watered_at: 40.days.ago, every: 7) # due 33 days ago

    due = plant.care_due_between('water', Date.current, Date.current + 14)

    assert_equal [{ date: Date.current, state: 'overdue', overdue_since: Date.current - 33 }], due
  end

  test 'care_due_between hides overdue when neither its due date nor today is in view' do
    plant = scheduled_plant(last_watered_at: 40.days.ago, every: 7)

    assert_empty plant.care_due_between('water', Date.current + 30, Date.current + 60)
  end

  test 'care_due_between returns nothing without a schedule baseline' do
    plant = @space.plants.create!(nickname: 'Fresh', species: @species)
    plant.update_columns(last_watered_at: nil, calculated_watering_days: nil)

    assert_empty plant.care_due_between('water', Date.current, Date.current + 30)
  end

  # Edit Plant moves the care anchor without logging any care, so the
  # resolution has to hang off the anchor rather than off CareLog.
  test 'moving last_watered_at forward clears the water-due notification' do
    plant = scheduled_plant(last_watered_at: 40.days.ago, every: 7)
    NotificationsSweeperJob.perform_now
    water_due = current_user.notifications.joins(:event)
                            .find_by!(noticed_events: { type: 'CareDue::WaterNotifier', record_id: plant.id })

    plant.update!(last_watered_at: Time.current)

    assert_not Noticed::Notification.exists?(water_due.id)
  end

  test 'renaming a plant leaves its water-due notification alone' do
    plant = scheduled_plant(last_watered_at: 40.days.ago, every: 7)
    NotificationsSweeperJob.perform_now
    water_due = current_user.notifications.joins(:event)
                            .find_by!(noticed_events: { type: 'CareDue::WaterNotifier', record_id: plant.id })

    plant.update!(nickname: 'Renamed')

    assert Noticed::Notification.exists?(water_due.id)
  end

  test 'a plant watered at 23:00 on a 1-day interval is due today at 08:00 the next morning' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      plant = scheduled_plant(last_watered_at: Time.zone.local(2026, 6, 9, 23, 0), every: 1)

      assert_equal 0, plant.days_until_water
      assert_equal :due_today, plant.water_status
      assert_equal ['water'], plant.tasks_on(Date.current).pluck(:kind)
    end
  end

  test 'feed status counts calendar days, not elapsed hours' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      plant = scheduled_plant(last_watered_at: 1.hour.ago, every: 7)
      plant.update_columns(last_fed_at: Time.zone.local(2026, 6, 9, 23, 0), calculated_feeding_days: 1)

      assert_equal 0, plant.days_until_feed
      assert_equal :due_today, plant.feed_status
    end
  end

  test 'due_soon thresholds stay at 2 days for water and 3 for feed' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      plant = scheduled_plant(last_watered_at: 1.hour.ago, every: 2)
      plant.update_columns(last_fed_at: 1.hour.ago, calculated_feeding_days: 3)

      assert_equal :due_soon, plant.water_status
      assert_equal :due_soon, plant.feed_status

      plant.update_columns(calculated_watering_days: 3, calculated_feeding_days: 4)

      assert_equal :healthy, plant.water_status
      assert_equal :healthy, plant.feed_status
    end
  end

  test 'a plant whose anchors have aged past 12 months can still be renamed' do
    plant = scheduled_plant(last_watered_at: 13.months.ago, every: 7)
    plant.update_columns(last_fed_at: 13.months.ago)

    assert plant.update(nickname: 'Still Here'), plant.errors.full_messages.to_sentence
  end

  test 'a plant whose anchor has aged past 12 months can still be rescheduled' do
    plant = scheduled_plant(last_watered_at: 13.months.ago, every: 7)

    assert_nothing_raised { plant.recalculate_schedule! }
  end

  test 'changing an existing plant\'s anchor still checks the 12-month and future bounds' do
    plant = scheduled_plant(last_watered_at: 2.days.ago, every: 7)

    assert_not plant.update(last_watered_at: 13.months.ago)
    assert plant.errors[:last_watered_at].any?
    assert_not plant.update(last_fed_at: 1.day.from_now)
    assert plant.errors[:last_fed_at].any?
  end

  test 'editing the anchor directly can move it backwards' do
    plant = scheduled_plant(last_watered_at: 1.hour.ago, every: 7)

    plant.update!(last_watered_at: 10.days.ago)

    assert_equal :overdue, plant.water_status
  end

  test 'destroying a plant destroys its care-due events and their notifications' do
    plant = scheduled_plant(last_watered_at: 40.days.ago, every: 7)
    NotificationsSweeperJob.perform_now
    water_due = current_user.notifications.joins(:event)
                            .find_by!(noticed_events: { type: 'CareDue::WaterNotifier', record_id: plant.id })

    plant.destroy!

    assert_not Noticed::Event.exists?(record_type: 'Plant', record_id: plant.id)
    assert_not Noticed::Notification.exists?(water_due.id)
  end

  test 'health_state follows water first: struggling when overdue, thirsty when due today' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      assert_equal :struggling, scheduled_plant(last_watered_at: 8.days.ago, every: 7).health_state
      assert_equal :thirsty, scheduled_plant(last_watered_at: 7.days.ago, every: 7).health_state
    end
  end

  test 'health_state treats overdue feed as watchful, never as trouble' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      plant = scheduled_plant(last_watered_at: Time.current, every: 7)
      plant.update_columns(last_fed_at: 31.days.ago, calculated_feeding_days: 30)

      assert_equal :watchful, plant.health_state
      assert_equal ['feed'], plant.care_due

      plant.update_columns(last_fed_at: 30.days.ago)

      assert_equal :watchful, plant.health_state

      plant.update_columns(last_fed_at: 29.days.ago)

      assert_equal :thriving, plant.health_state
      assert_equal [], plant.care_due
    end
  end

  test 'health_state turns watchful in the last quarter of the schedule, two days at most' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      { 1 => 0, 2 => 0, 3 => 0, 4 => 1, 5 => 1, 7 => 1, 8 => 2, 14 => 2, 30 => 2 }.each do |every, window|
        plant = scheduled_plant(last_watered_at: Time.current, every: every)

        plant.update_columns(last_watered_at: (every - window - 1).days.ago)
        assert_equal :thriving, plant.health_state, "#{every}-day plant, #{window + 1} days before it is due"
        next if window.zero?

        plant.update_columns(last_watered_at: (every - window).days.ago)
        assert_equal :watchful, plant.health_state, "#{every}-day plant, #{window} days before it is due"
      end
    end
  end

  test 'health_state is recovering for three days counting the rescue, then ages out' do
    rescued_at = Time.zone.local(2026, 6, 10, 23, 30)
    plant = scheduled_plant(last_watered_at: rescued_at, every: 14)
    plant.update_columns(recovering_since: rescued_at)

    { 10 => :recovering, 11 => :recovering, 12 => :recovering, 13 => :thriving }.each do |day, state|
      travel_to(Time.zone.local(2026, 6, day, 23, 45)) { assert_equal state, plant.health_state, "10 June rescue, on the #{day}th" }
    end
  end

  test 'health_state puts due water ahead of recovering, and recovering ahead of watchful' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      plant = scheduled_plant(last_watered_at: 2.days.ago, every: 2)
      plant.update_columns(recovering_since: 2.days.ago)

      assert_equal :thirsty, plant.health_state

      plant.update_columns(calculated_watering_days: 4, calculated_feeding_days: 1, last_fed_at: 5.days.ago)

      assert_equal :recovering, plant.health_state
    end
  end

  test 'a plant with no schedule is thriving with nothing due' do
    plant = @space.plants.create!(nickname: 'Mystery')

    assert_equal :thriving, plant.health_state
    assert_equal [], plant.care_due
  end

  test 'care_due lists water and feed when each is due today or overdue' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      plant = scheduled_plant(last_watered_at: 7.days.ago, every: 7)
      plant.update_columns(last_fed_at: 31.days.ago, calculated_feeding_days: 30)

      assert_equal %w[water feed], plant.care_due

      plant.update_columns(last_fed_at: Time.current)

      assert_equal ['water'], plant.care_due
    end
  end

  test 'editing the last-watered date never marks a rescue' do
    plant = scheduled_plant(last_watered_at: 20.days.ago, every: 7)

    plant.update!(last_watered_at: Time.current)

    assert_nil plant.reload.recovering_since
  end

  test 'left to the rain when water was due on the marked date or the day before' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      { 5 => false, 6 => false, 7 => true, 8 => true, 9 => false }.each do |watered_days_ago, left_to_rain|
        plant = plant_under_rain(last_watered_at: watered_days_ago.days.ago)

        assert_equal left_to_rain, plant.left_to_rain?, "watered #{watered_days_ago} days ago on a 7-day schedule"
      end
    end
  end

  test 'the hold runs from midnight on its date to 5am the next morning' do
    plant = plant_under_rain(last_watered_at: Time.zone.local(2026, 6, 3, 12))

    clock = { [9, 23, 59] => false, [10, 0, 0] => true, [10, 23, 0] => true, [11, 0, 30] => true, [11, 4, 59] => true, [11, 5, 0] => false }

    clock.each do |moment, left_to_rain|
      travel_to(Time.zone.local(2026, 6, *moment)) { assert_equal left_to_rain, plant.left_to_rain?, moment.inspect }
    end
  end

  test 'a plant that comes due after midnight is not held by yesterday\'s forecast' do
    plant = plant_under_rain(last_watered_at: Time.zone.local(2026, 6, 4, 12))

    travel_to Time.zone.local(2026, 6, 11, 0, 30) do
      assert_equal([false, ['water']], [plant.left_to_rain?, plant.care_due])
    end
  end

  test 'a held plant needs no water but reads thirsty or struggling all the same, and its feed stands' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      due_today = plant_under_rain(last_watered_at: 7.days.ago)
      due_yesterday = plant_under_rain(last_watered_at: 8.days.ago)
      due_yesterday.update_columns(last_fed_at: 31.days.ago, calculated_feeding_days: 30)

      assert_equal([:thirsty, :due_today, []], [due_today.health_state, due_today.water_status, due_today.care_due])
      assert_equal([:struggling, :overdue, ['feed']], [due_yesterday.health_state, due_yesterday.water_status, due_yesterday.care_due])
      assert_equal([true, ['feed']], due_yesterday.as_json.values_at(:left_to_rain, :care_due))
    end
  end

  test 'a held watering is off today\'s tasks, on every later day\'s, and still due on the journal calendar' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      plant = plant_under_rain(last_watered_at: 7.days.ago)

      assert_empty plant.tasks_on(Date.current)
      assert_equal ['water'], plant.tasks_on(Date.current + 1).pluck(:kind)
      assert_equal ['water'], plant.tasks_on(Date.current + 6).pluck(:kind)
      assert_equal [Plant::DUE_TODAY], plant.care_due_between('water', Date.current, Date.current).pluck(:state)
    end
  end

  test 'a plant with no schedule is never left to the rain' do
    plant = plant_under_rain(last_watered_at: 7.days.ago)
    plant.update_columns(calculated_watering_days: nil)

    assert_equal false, plant.left_to_rain?
  end

  test 'moving a plant into a wet space holds it and clears its water reminder, moving it out ends the hold' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      patio = wet_patio
      plant = scheduled_plant(last_watered_at: 7.days.ago, every: 7)
      CareDue::WaterNotifier.with(record: plant, plant_id: plant.id, plant_nickname: plant.nickname, days_overdue: 0).deliver(plant.user)

      plant.update!(space: patio)

      assert_equal([true, []], [plant.left_to_rain?, plant.care_due])
      assert_not plant.noticed_events.exists?

      plant.update!(space: @space)

      assert_equal([false, ['water']], [plant.left_to_rain?, plant.care_due])
    end
  end

  test 'undoing a rainy day hands a plant that was due back to today\'s rain' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      plant = plant_under_rain(last_watered_at: 7.days.ago)
      rain_day = plant.user.rain_days.create!(fell_on: Date.yesterday, rainfall_mm: 6, occurred_at: Date.yesterday.in_time_zone.noon)
      plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: rain_day.occurred_at, rain_day: rain_day)
      assert_equal false, plant.reload.left_to_rain?

      rain_day.dismiss!

      assert_equal([true, :due_today], [plant.reload.left_to_rain?, plant.water_status])
    end
  end

  private def plant_under_rain(last_watered_at:)
    plant = scheduled_plant(last_watered_at: last_watered_at, every: 7)
    plant.update_columns(space_id: wet_patio.id)
    plant.reload
  end

  private def wet_patio
    @space.user.spaces.create_with(category: 'outdoor', rain_expected_on: Date.new(2026, 6, 10)).find_or_create_by!(name: 'Wet patio')
  end

  private def scheduled_plant(last_watered_at:, every:)
    plant = @space.plants.create!(nickname: 'Cadence', species: @species)
    plant.update_columns(last_watered_at: last_watered_at, calculated_watering_days: every)
    plant
  end

  private def current_user
    @space.user
  end

  private def add_photo(plant, taken_at:)
    plant.plant_photos.create!(taken_at: taken_at, image: fixture_image)
  end

  private def fixture_image
    fixture_file_upload('test_plant.jpg', 'image/jpeg')
  end
end
