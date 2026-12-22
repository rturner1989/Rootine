# frozen_string_literal: true

require 'test_helper'

# rubocop:disable-next Rails/SkipsModelValidations -- update_columns seeds anchors and states the validations or callbacks would refuse
class RainDayTest < ActiveSupport::TestCase
  include ActiveJob::TestHelper

  # Late afternoon, so "today" has room for care after a noon watering.
  setup do
    travel_to Time.current.change(hour: 17)
    @rosa = users(:rosa)
    @olive = plants(:olive)
    @basil = plants(:basil)
    [@olive, @basil].each { |plant| plant.update_columns(last_watered_at: 5.days.ago) }
    @john = users(:john)
    @sir = plants(:sir_plantalot)
    @rain_day = create_rain_day(@john)
  end

  test 'a person has one rainy day per date, in the model and in the database' do
    second = @rain_day.dup

    assert_not second.valid?
    assert second.errors[:fell_on].present?
    assert_raises(ActiveRecord::RecordNotUnique) { second.save!(validate: false) }
  end

  test 'two people can have a rainy day on the same date' do
    assert create_rain_day(users(:jane)).persisted?
  end

  test 'needs a date, a time and an amount above zero' do
    rain_day = RainDay.new(user: @john, rainfall_mm: 0)

    assert_not rain_day.valid?
    assert_equal [:fell_on, :occurred_at, :rainfall_mm], rain_day.errors.attribute_names.sort
  end

  test 'one rainy day cannot water the same plant twice' do
    water(@sir)

    assert_raises(ActiveRecord::RecordNotUnique) { water(@sir) }
  end

  test 'one rainy day can water several plants' do
    water(@sir)

    assert water(plants(:spike)).persisted?
  end

  test 'deleting a plant or its space leaves the rainy day' do
    water(@sir)
    water(plants(:spike))

    @sir.destroy!
    plants(:spike).space.destroy!

    assert RainDay.exists?(@rain_day.id)
    assert_empty @rain_day.care_logs.reload
  end

  test 'deleting an account removes its rainy days and nobody else\'s' do
    water(@sir)
    other = create_rain_day(users(:jane))

    @john.destroy!

    assert_equal [other], RainDay.all.to_a
  end

  test 'rain waters every plant in reach, due or not, and dates it noon that day' do
    @olive.update_columns(last_watered_at: 20.days.ago)

    rain_day = record_rain

    assert_equal [@basil, @olive].sort_by(&:id), rain_day.care_logs.map(&:plant).sort_by(&:id)
    assert_equal([noon(1)] * 2, [@olive, @basil].map { |plant| plant.reload.last_watered_at })
    assert_equal noon(1), rain_day.occurred_at
    assert_in_delta 6.8, rain_day.rainfall_mm
  end

  test 'rain reaches only this person\'s plants in active, outdoor, open spaces' do
    space_with_plant(name: 'Study', category: 'indoor')
    space_with_plant(name: 'Covered balcony', category: 'outdoor', open_to_rain: false)
    space_with_plant(name: 'Old patio', category: 'outdoor').space.update_columns(archived_at: 1.day.ago)
    space_with_plant(name: 'Yard', category: 'outdoor', user: users(:jane))

    assert_equal [@olive, @basil].map(&:id).sort, record_rain.care_logs.pluck(:plant_id).sort
  end

  test 'a plant added after the watering\'s time is not watered, one added before it is' do
    @olive.update_columns(created_at: noon(1) + 6.hours)
    @basil.update_columns(created_at: noon(1) - 1.minute)

    assert_equal [@basil.id], record_rain.care_logs.pluck(:plant_id)
  end

  test 'with no plant in reach nothing is recorded' do
    @olive.space.update!(open_to_rain: false)

    assert_no_difference ['RainDay.count', 'CareLog.count', 'Noticed::Event.count'] do
      assert_nil record_rain
    end
  end

  test 'a time still to come is brought back to now' do
    rain_day = RainDay.record(user: @rosa, fell_on: Date.current, rainfall_mm: 6.8, occurred_at: 2.hours.from_now)

    assert_equal Time.current, rain_day.occurred_at
  end

  test 'the same date is recorded once, also after it was undone' do
    rain_day = record_rain

    assert_no_difference ['RainDay.count', 'CareLog.count', 'Noticed::Event.count'] do
      assert_nil record_rain
    end

    rain_day.dismiss!

    assert_no_difference ['RainDay.count', 'CareLog.count', 'Noticed::Event.count'] do
      assert_nil record_rain
    end
    assert_equal 5.days.ago, @olive.reload.last_watered_at
  end

  test 'a failure on the last plant leaves nothing behind' do
    # A blank nickname fails the save that moves the last plant's schedule.
    last_plant = [@olive, @basil].max_by(&:id)
    last_plant.update_columns(nickname: '')

    assert_no_enqueued_jobs do
      assert_no_difference ['RainDay.count', 'CareLog.count', 'Noticed::Event.count', 'Noticed::Notification.count'] do
        assert_raises(ActiveRecord::RecordInvalid) { record_rain }
      end
    end
    assert_equal 5.days.ago, [@olive, @basil].min_by(&:id).reload.last_watered_at
  end

  test 'the note is not pushed when an outer transaction rolls back' do
    assert_no_enqueued_jobs only: Noticed::EventJob do
      ActiveRecord::Base.transaction do
        record_rain
        raise ActiveRecord::Rollback
      end
    end

    assert_enqueued_jobs(1, only: Noticed::EventJob) { record_rain }
  end

  test 'rain earns no credit, also after the aggregates are recomputed' do
    @olive.care_logs.create!(care_type: CareLog::WATERING, performed_at: 2.days.ago)
    @rosa.recompute_aggregates!
    credit = %w[care_logs_count current_care_streak_days longest_care_streak_days last_care_logged_on]
    before = @rosa.reload.slice(*credit)

    assert_no_enqueued_jobs(only: CheckAchievementsJob) { record_rain }
    assert_equal before, @rosa.reload.slice(*credit)

    @rosa.recompute_aggregates!
    assert_equal before, @rosa.reload.slice(*credit)
  end

  test 'rain clears a water reminder' do
    @olive.update_columns(last_watered_at: 20.days.ago)
    CareDue::WaterNotifier.with(record: @olive, plant_id: @olive.id, plant_nickname: 'Olive', days_overdue: 13).deliver(@rosa)

    record_rain

    assert_empty @olive.noticed_events.reload
  end

  test 'a late plant is judged by the person\'s calendar day, whatever zone the caller is in' do
    # 23:30 UTC nine days ago is already the next day in Sydney, so there the
    # plant came due on the day it rained and is not late.
    @rosa.update!(timezone: 'Australia/Sydney')
    @olive.update_columns(last_watered_at: 9.days.ago.change(hour: 23, min: 30))

    Time.use_zone('UTC') { record_rain }

    assert_nil @olive.reload.recovering_since
  end

  test 'undo puts the schedule back, removes the waterings and the note, and keeps the day' do
    before = @olive.last_watered_at
    rain_day = record_rain

    assert_difference -> { CareLog.count } => -2, -> { @rosa.notifications.count } => -1, -> { RainDay.count } => 0 do
      rain_day.dismiss!
    end
    assert_equal before, @olive.reload.last_watered_at
    assert rain_day.reload.dismissed_at
    assert_empty rain_day.noticed_events
  end

  test 'a plant watered by hand that afternoon keeps its later date, before and after the undo' do
    watered_at = noon(1) + 3.hours
    water_by_hand(@olive, watered_at)
    rain_day = record_rain
    assert_equal watered_at, @olive.reload.last_watered_at

    rain_day.dismiss!
    assert_equal watered_at, @olive.reload.last_watered_at
  end

  test 'a plant watered by hand after the rain was recorded keeps that date after the undo' do
    rain_day = record_rain
    water_by_hand(@olive, 1.hour.ago)

    rain_day.dismiss!

    assert_equal 1.hour.ago, @olive.reload.last_watered_at
  end

  test 'a last-watered date edited since the rain is left alone' do
    rain_day = record_rain
    @olive.reload.update!(last_watered_at: 9.days.ago)

    rain_day.dismiss!

    assert_equal 9.days.ago, @olive.reload.last_watered_at
  end

  test 'a hand watering at the same noon survives the undo, whichever was logged first' do
    water_by_hand(@olive, noon(1))
    rain_day = record_rain
    travel 1.minute
    water_by_hand(@basil.reload, noon(1))

    rain_day.dismiss!

    assert_equal([noon(1)] * 2, [@olive, @basil].map { |plant| plant.reload.last_watered_at })
  end

  test 'two rainy days undone in either order end on the date before both' do
    before = @olive.last_watered_at

    [[0, 1], [1, 0]].each_with_index do |undo_order, attempt|
      rain_days = [record_rain(days_ago: 4 - (2 * attempt)), record_rain(days_ago: 3 - (2 * attempt))]
      assert_equal noon(3 - (2 * attempt)), @olive.reload.last_watered_at

      undo_order.each { |index| rain_days[index].dismiss! }
      assert_equal before, @olive.reload.last_watered_at, "undone in order #{undo_order}"
    end
  end

  test 'two rainy days recorded newest first still go back to the date before both, in either order' do
    before = @olive.last_watered_at

    [[0, 1], [1, 0]].each_with_index do |undo_order, attempt|
      rain_days = [3, 4].map do |days_ago|
        travel 1.minute
        record_rain(days_ago: days_ago - (2 * attempt))
      end

      undo_order.each { |index| rain_days[index].dismiss! }
      assert_equal before, @olive.reload.last_watered_at, "undone in order #{undo_order}"
    end
  end

  test 'undoing two of three rainy days recorded out of order leaves the third in force' do
    newest, _oldest, middle = [1, 4, 2].map do |days_ago|
      travel 1.minute
      record_rain(days_ago: days_ago)
    end

    newest.dismiss!
    assert_equal noon(2), @olive.reload.last_watered_at

    middle.dismiss!
    assert_equal noon(4), @olive.reload.last_watered_at
  end

  test 'a watering whose plant was loaded before the rain does not pull the date back' do
    loaded_before_rain = Plant.find(@olive.id)
    record_rain

    water_by_hand(loaded_before_rain, noon(3))

    assert_equal noon(1), @olive.reload.last_watered_at
  end

  test 'a watering that waited for the rain to be recorded counts as logged after it' do
    rain_day = nil
    rain_first = -> { rain_day = record_rain.tap { travel 1.minute } }
    waiting = @olive.care_logs.build(care_type: CareLog::WATERING, performed_at: noon(1))
    waiting.plant.define_singleton_method(:lock!) do |*args|
      rain_first.call
      super(*args)
    end
    waiting.save!

    rain_day.dismiss!

    assert_equal noon(1), @olive.reload.last_watered_at
  end

  test 'a plant whose acquired date is tomorrow in the zone the person moved to is still watered' do
    @olive.update_columns(acquired_at: Date.tomorrow)

    assert_equal 2, record_rain.care_logs.count
  end

  test 'undoing the earlier of two rainy days leaves the later one in force' do
    earlier = record_rain(days_ago: 3)
    record_rain(days_ago: 1)

    earlier.dismiss!

    assert_equal noon(1), @olive.reload.last_watered_at
  end

  test 'undo keeps a date the person had moved back before the rain' do
    water_by_hand(@olive, noon(3))
    @olive.reload.update!(last_watered_at: 9.days.ago)
    travel 1.minute

    record_rain.dismiss!

    assert_equal 9.days.ago - 1.minute, @olive.reload.last_watered_at
  end

  test 'a watering backdated between two undone rainy days is where the plant ends up' do
    earlier = record_rain(days_ago: 3)
    travel 1.minute
    water_by_hand(@olive.reload, noon(4))
    travel 1.minute
    later = record_rain(days_ago: 1)

    [earlier, later].each(&:dismiss!)

    assert_equal noon(4), @olive.reload.last_watered_at
  end

  test 'undo lands on a watering backdated to before the rain but logged after it' do
    rain_day = record_rain
    travel 1.minute
    water_by_hand(@olive.reload, noon(3))
    assert_equal noon(1), @olive.reload.last_watered_at

    rain_day.dismiss!

    assert_equal([noon(3), 5.days.ago - 1.minute], [@olive, @basil].map { |plant| plant.reload.last_watered_at })
  end

  test 'a plant last watered over 12 months ago goes back to that date' do
    @olive.update_columns(last_watered_at: 14.months.ago)
    rain_day = record_rain

    rain_day.dismiss!

    assert_equal 14.months.ago, @olive.reload.last_watered_at
  end

  test 'undo clears recovering when the rain started it' do
    @olive.update_columns(last_watered_at: 20.days.ago)
    rain_day = record_rain
    assert_equal noon(1), @olive.reload.recovering_since

    rain_day.dismiss!

    assert_nil @olive.reload.recovering_since
  end

  test 'undo leaves recovering alone when a hand watering started it, even at the same noon' do
    [@olive, @basil].each { |plant| plant.update_columns(last_watered_at: 20.days.ago) }
    water_by_hand(@olive, noon(2))
    water_by_hand(@basil, noon(1))

    record_rain.dismiss!

    assert_equal([noon(2), noon(1)], [@olive, @basil].map { |plant| plant.reload.recovering_since })
  end

  test 'a plant deleted since the rain does not stop the undo' do
    rain_day = record_rain
    @basil.destroy!

    rain_day.dismiss!

    assert_equal 5.days.ago, @olive.reload.last_watered_at
  end

  test 'a second undo that loaded the day before the first finished finds nothing' do
    rain_day = record_rain
    stale_copy = RainDay.find(rain_day.id)
    rain_day.dismiss!
    dismissed_at = rain_day.reload.dismissed_at
    water_by_hand(@olive.reload, 1.hour.ago)

    travel 1.minute
    assert_raises(ActiveRecord::RecordNotFound) { stale_copy.dismiss! }
    assert_equal dismissed_at, rain_day.reload.dismissed_at
  end

  test 'a day counts as rain from exactly 5 mm' do
    assert_nil record_yesterday(4.99)
    assert_nil record_yesterday(nil)
    assert_nil record_yesterday(0)

    assert_equal 5, record_yesterday(5.0).rainfall_mm
  end

  test 'a day missing from the forecast records nothing, however wet today is' do
    weather = { today: Date.current, time_zone: Time.zone, days: { Date.current => { rainfall_mm: 40.0 } } }

    assert_nil RainDay.record_yesterday(user: @rosa, weather: weather)
  end

  test 'yesterday\'s noon is the location\'s, either side of the date line and over a clock change' do
    noons = {
      ['Pacific/Kiritimati', Date.new(2026, 12, 11)] => Time.utc(2026, 12, 9, 22),
      ['Pacific/Pago_Pago', Date.new(2026, 12, 9)] => Time.utc(2026, 12, 8, 23),
      ['Europe/London', Date.new(2026, 3, 30)] => Time.utc(2026, 3, 29, 11),
      ['Europe/London', Date.new(2026, 10, 26)] => Time.utc(2026, 10, 25, 12)
    }
    Plant.where(space: @olive.space).update_all(created_at: Time.utc(2026, 1, 1))
    travel_to Time.utc(2026, 12, 10, 12)

    noons.each do |(time_zone, today), noon|
      rain_day = record_yesterday(6.8, today: today, time_zone: ActiveSupport::TimeZone[time_zone])

      assert_equal [today - 1, noon], [rain_day.fell_on, rain_day.occurred_at]
    end
  end

  private def noon(days_ago)
    days_ago.days.ago.noon
  end

  private def record_rain(days_ago: 1)
    RainDay.record(user: @rosa, fell_on: days_ago.days.ago.to_date, rainfall_mm: 6.8, occurred_at: noon(days_ago))
  end

  private def record_yesterday(rainfall_mm, today: Date.current, time_zone: Time.zone)
    weather = { today: today, time_zone: time_zone, days: { today - 1 => { rainfall_mm: rainfall_mm }, today => { rainfall_mm: 40.0 } } }
    RainDay.record_yesterday(user: @rosa, weather: weather)
  end

  private def water_by_hand(plant, performed_at)
    plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: performed_at)
  end

  private def space_with_plant(user: @rosa, **space_attributes)
    space = user.spaces.create!(space_attributes)
    plant = space.plants.create!(nickname: "In #{space.name}", species: species(:snake_plant))
    plant.update_columns(created_at: 60.days.ago)
    plant
  end

  private def create_rain_day(user)
    user.rain_days.create!(fell_on: Date.yesterday, rainfall_mm: 6.8, occurred_at: Date.yesterday.noon)
  end

  private def water(plant)
    plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: @rain_day.occurred_at, rain_day: @rain_day)
  end
end
