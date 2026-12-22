# frozen_string_literal: true

require 'test_helper'

# rubocop:disable-next Rails/SkipsModelValidations -- update_columns states a person the claim or the validations would not produce
class RainCheckJobTest < ActiveJob::TestCase
  # Rosa's Reykjavik keeps UTC, so her day is the test's day.
  setup do
    travel_to Time.utc(2026, 12, 10, 5)
    @rosa = users(:rosa)
    @olive = plants(:olive)
    Plant.where(space: @olive.space).update_all(last_watered_at: 5.days.ago, created_at: 60.days.ago)
    @requests = []
    answer_with { weather }
  end

  teardown { RainCheckJob.client_class = OpenMeteoClient }

  test 'yesterday\'s rain waters the plants, dated noon that day' do
    RainCheckJob.perform_now

    rain_day = @rosa.rain_days.sole
    assert_equal Date.new(2026, 12, 9), rain_day.fell_on
    assert_equal Time.utc(2026, 12, 9, 12), rain_day.occurred_at
    assert_in_delta 6.8, rain_day.rainfall_mm
    assert_equal Time.utc(2026, 12, 9, 12), @olive.reload.last_watered_at
    assert_equal [{ latitude: 64.1466, longitude: -21.9426 }], @requests
  end

  test 'nobody is handled before 5am their time, and everyone from then on' do
    travel_to Time.utc(2026, 12, 10, 4, 59)
    RainCheckJob.perform_now
    assert_empty @requests
    assert_nil @rosa.reload.rain_checked_on

    travel_to Time.utc(2026, 12, 10, 5)
    RainCheckJob.perform_now
    assert_equal 1, @requests.size
    assert_equal Date.new(2026, 12, 10), @rosa.reload.rain_checked_on
  end

  test 'a run that comes late in the day still handles them, once' do
    travel_to Time.utc(2026, 12, 10, 21)

    2.times { RainCheckJob.perform_now }

    assert_equal 1, @requests.size
    assert_equal 1, @rosa.rain_days.count
  end

  test 'the next day is a new attempt' do
    RainCheckJob.perform_now
    travel 1.day
    RainCheckJob.perform_now

    assert_equal [Date.new(2026, 12, 9), Date.new(2026, 12, 10)], @rosa.rain_days.order(:fell_on).pluck(:fell_on)
  end

  test 'a dry day, a failed request and an error each spend the day' do
    outcomes = [-> { weather(rainfall_mm: 0.0) }, -> {}, -> { raise 'broken' }]

    outcomes.each do |outcome|
      @requests.clear
      @rosa.update_columns(rain_checked_on: nil)
      answer_with(&outcome)

      2.times { RainCheckJob.perform_now }

      assert_equal 1, @requests.size
      assert_equal Date.new(2026, 12, 10), @rosa.reload.rain_checked_on
    end
    assert_empty RainDay.all
  end

  test 'only people with a whole saved location are asked about' do
    [{ latitude: nil }, { longitude: nil }, { latitude: nil, longitude: nil }].each do |missing|
      @rosa.update_columns({ latitude: 64.1466, longitude: -21.9426 }.merge(missing))
      RainCheckJob.perform_now
    end

    assert_empty @requests
    assert_nil @rosa.reload.rain_checked_on
  end

  test 'only people with a plant in an active, outdoor, open space are asked about' do
    [{ category: 'indoor' }, { open_to_rain: false }, { archived_at: 1.day.ago }].each do |out_of_reach|
      @olive.space.update_columns({ category: 'outdoor', open_to_rain: true, archived_at: nil }.merge(out_of_reach))
      RainCheckJob.perform_now
    end
    @olive.space.update_columns(archived_at: nil)
    @olive.space.plants.destroy_all
    RainCheckJob.perform_now

    assert_empty @requests
  end

  test 'someone who becomes eligible mid-day is handled at the next run' do
    @olive.space.update!(open_to_rain: false)
    RainCheckJob.perform_now
    @olive.space.update!(open_to_rain: true)
    travel 6.hours
    RainCheckJob.perform_now

    assert_equal 1, @requests.size
  end

  test 'several spaces in reach are still one request' do
    @rosa.spaces.create!(name: 'Balcony', category: 'outdoor').plants.create!(nickname: 'Ivy', species: species(:snake_plant))

    RainCheckJob.perform_now

    assert_equal 1, @requests.size
  end

  test 'an error for one person does not stop the next, and the log names neither them nor their place' do
    give_johns_plants_rain
    answer_with { |latitude| latitude > 60 ? raise("no answer for #{@rosa.email} at 64.1466") : weather }

    log = capture_log { RainCheckJob.perform_now }

    assert_equal 2, @requests.size
    assert_equal [users(:john)], RainDay.all.map(&:user)
    assert_includes log, "Rain check failed for user #{@rosa.id}: RuntimeError"
    [@rosa.email, @rosa.name, '64.1466', '21.9426'].each { |personal| assert_not_includes log, personal }
  end

  test 'a run that starts while another is asking about someone leaves them to it' do
    answer_with do
      RainCheckJob.perform_now if @requests.one?
      weather
    end

    RainCheckJob.perform_now

    assert_equal 1, @requests.size
    assert_equal 1, @rosa.rain_days.count
  end

  test 'finding who is due takes the same queries however many there are' do
    @rosa.update_columns(rain_checked_on: Date.new(2026, 12, 10))
    alone = count_queries { RainCheckJob.perform_now }
    give_johns_plants_rain
    users(:john).update_columns(rain_checked_on: Date.new(2026, 12, 10))

    together = count_queries { RainCheckJob.perform_now }

    assert_equal alone, together
  end

  test 'someone abroad is handled on their own morning, with the location\'s dates' do
    # 05:00 on the 10th in Los Angeles is already the 11th in Auckland.
    @rosa.update_columns(timezone: 'America/Los_Angeles')
    travel_to Time.utc(2026, 12, 10, 13)
    answer_with { weather(today: Date.new(2026, 12, 11), time_zone: 'Pacific/Auckland') }

    RainCheckJob.perform_now

    assert_equal Date.new(2026, 12, 10), @rosa.reload.rain_checked_on
    assert_equal Date.new(2026, 12, 10), @rosa.rain_days.sole.fell_on
    assert_equal Time.utc(2026, 12, 9, 23), @rosa.rain_days.sole.occurred_at
  end

  test 'a chance of rain of 60% marks the open outdoor spaces for that date, 59% does not' do
    greenhouse = @rosa.spaces.create!(name: 'Greenhouse', icon: 'greenhouse', category: 'outdoor')
    hallway = @rosa.spaces.create!(name: 'Hallway', category: 'indoor')

    { 59 => nil, 60 => Date.new(2026, 12, 10), 100 => Date.new(2026, 12, 10), nil => nil }.each do |chance, marked_on|
      @rosa.update_columns(rain_checked_on: nil)
      answer_with { weather(rainfall_mm: 0.0, rain_probability: chance) }

      RainCheckJob.perform_now

      assert_equal [marked_on, nil, nil], [@olive.space, greenhouse, hallway].map { |space| space.reload.rain_expected_on }, "at #{chance.inspect}%"
    end
  end

  test 'yesterday\'s chance of rain holds nothing' do
    answer_with do
      weather(rainfall_mm: 0.0).tap { |answer| answer[:days][Date.new(2026, 12, 9)][:rain_probability] = 100 }
    end

    RainCheckJob.perform_now

    assert_nil @olive.space.reload.rain_expected_on
  end

  test 'a wet forecast removes the water reminder of a held plant and keeps its feed reminder' do
    @olive.update_columns(last_watered_at: 7.days.ago, last_fed_at: 90.days.ago, calculated_feeding_days: 30)
    plants(:basil).update_columns(last_watered_at: 9.days.ago)
    NotificationsSweeperJob.perform_now
    assert_equal %w[CareDue::FeedNotifier CareDue::WaterNotifier], reminders(@olive)
    answer_with { weather(rainfall_mm: 0.0, rain_probability: 80) }

    RainCheckJob.perform_now

    assert_equal ['CareDue::FeedNotifier'], reminders(@olive)
    assert_equal ['CareDue::WaterNotifier'], reminders(plants(:basil)), 'two days overdue is past waiting for rain'
  end

  test 'a dry forecast removes no reminder' do
    @olive.update_columns(last_watered_at: 7.days.ago)
    NotificationsSweeperJob.perform_now
    answer_with { weather(rainfall_mm: 0.0) }

    RainCheckJob.perform_now

    assert_equal ['CareDue::WaterNotifier'], reminders(@olive)
  end

  test 'today is still held when yesterday\'s rain could not be recorded' do
    @olive.update_columns(last_watered_at: 7.days.ago)
    more_than_the_column_holds = 1_000_000
    answer_with { weather(rainfall_mm: more_than_the_column_holds, rain_probability: 80) }

    log = capture_log { RainCheckJob.perform_now }

    assert_empty RainDay.all
    assert_predicate @olive.reload, :left_to_rain?
    assert_equal 1, log.scan("Rain check failed for user #{@rosa.id}: ActiveRecord::RangeError").size
  end

  test 'a hold that could not be saved leaves yesterday\'s rain recorded' do
    answer_with { weather.merge(days: { Date.new(2026, 12, 9) => { rainfall_mm: 6.8 }, Date.new(2026, 12, 10) => { rain_probability: 'high' } }) }

    capture_log { RainCheckJob.perform_now }

    assert_equal 1, @rosa.rain_days.count
    assert_nil @olive.space.reload.rain_expected_on
  end

  test 'a rainy yesterday waters first, so a wet today holds only what is still due' do
    @olive.update_columns(calculated_watering_days: 1)
    answer_with { weather(rain_probability: 80) }

    RainCheckJob.perform_now

    assert_equal Time.utc(2026, 12, 9, 12), @olive.reload.last_watered_at
    assert_equal([true, :due_today], [@olive.left_to_rain?, @olive.water_status])
    assert_equal([false, :healthy], [plants(:basil).reload.left_to_rain?, plants(:basil).water_status])
  end

  test 'a held plant is let go at 5am the next morning, wet or dry, unless it is still within a day' do
    @olive.update_columns(last_watered_at: Time.utc(2026, 12, 2, 12))
    plants(:basil).update_columns(last_watered_at: Time.utc(2026, 12, 3, 12))
    answer_with { weather(rainfall_mm: 0.0, rain_probability: 80) }
    RainCheckJob.perform_now
    assert_equal [true, true], held

    travel_to Time.utc(2026, 12, 11, 4, 59)
    assert_equal [true, true], held

    travel_to Time.utc(2026, 12, 11, 5)
    assert_equal [false, false], held

    RainCheckJob.perform_now
    assert_equal [false, true], held

    travel_to Time.utc(2026, 12, 12, 5)
    answer_with { weather(rainfall_mm: 0.0, rain_probability: 10) }
    RainCheckJob.perform_now
    assert_equal [false, false], held
  end

  test 'a failed request leaves the last mark to run out by itself' do
    @olive.update_columns(last_watered_at: 7.days.ago)
    answer_with { weather(rainfall_mm: 0.0, rain_probability: 80) }
    RainCheckJob.perform_now

    travel_to Time.utc(2026, 12, 11, 5)
    answer_with { nil }
    RainCheckJob.perform_now

    assert_equal Date.new(2026, 12, 10), @olive.space.reload.rain_expected_on
    assert_not_predicate @olive.reload, :left_to_rain?
  end

  test 'a hold that ends dry sends the reminder the night\'s sweep left out' do
    @rosa.update_columns(timezone: 'America/New_York')
    Time.use_zone('America/New_York') do
      Plant.where(space: @olive.space).update_all(last_watered_at: Time.zone.local(2026, 12, 9, 12))
      @olive.update_columns(last_watered_at: Time.zone.local(2026, 12, 3, 12))
      travel_to Time.zone.local(2026, 12, 10, 5)
      answer_with { weather(rainfall_mm: 0.0, rain_probability: 80) }
      RainCheckJob.perform_now

      travel_to Time.zone.local(2026, 12, 11, 2)
      NotificationsSweeperJob.perform_now
      assert_empty reminders(@olive)

      travel_to Time.zone.local(2026, 12, 11, 5)
      answer_with { weather(rainfall_mm: 0.0) }
      assert_enqueued_jobs(1, only: Noticed::EventJob) { RainCheckJob.perform_now }
      assert_equal ['CareDue::WaterNotifier'], reminders(@olive)
      assert_equal 1, @olive.noticed_events.where(type: 'CareDue::WaterNotifier').sole.params[:days_overdue]
      assert_empty reminders(plants(:basil))
    end
  end

  test 'a hold that ends without a forecast still sends the reminder, unless they are muted' do
    @olive.update_columns(last_watered_at: 7.days.ago)
    outcomes = [[true, -> {}, 1], [true, -> { raise 'broken' }, 1], [false, -> {}, 0]]
    outcomes.each do |wants_reminders, answer, expected|
      Noticed::Event.destroy_all
      @olive.space.update_columns(rain_expected_on: Date.yesterday)
      @rosa.update_columns(notify_care_reminders: wants_reminders, rain_checked_on: nil)
      answer_with { answer.call }

      capture_log { RainCheckJob.perform_now }

      assert_equal expected, reminders(@olive).size
    end
  end

  test 'a plant that was never held keeps its reminder as it was, read' do
    @olive.update_columns(last_watered_at: 12.days.ago)
    NotificationsSweeperJob.perform_now
    @rosa.notifications.update_all(read_at: Time.current)
    @olive.space.update_columns(rain_expected_on: Date.yesterday)
    answer_with { weather(rainfall_mm: 0.0) }

    reminder = @olive.noticed_events.find_by!(type: 'CareDue::WaterNotifier')
    assert_no_changes(-> { reminder.notifications.pluck(:read_at, :created_at) }) { RainCheckJob.perform_now }
    assert_equal ['CareDue::WaterNotifier'], reminders(@olive)
  end

  test 'a mark from before yesterday sends nothing' do
    @olive.update_columns(last_watered_at: 7.days.ago)
    @olive.space.update_columns(rain_expected_on: 2.days.ago.to_date)
    answer_with { nil }

    RainCheckJob.perform_now

    assert_empty reminders(@olive)
  end

  test 'rain that came on the held day leaves nothing to remind about' do
    @olive.update_columns(last_watered_at: 7.days.ago)
    @olive.space.update_columns(rain_expected_on: Date.yesterday)

    RainCheckJob.perform_now

    assert_empty reminders(@olive)
  end

  test 'a location a day ahead holds only once its date is the person\'s too, until their next morning' do
    @rosa.update_columns(timezone: 'America/Los_Angeles')
    travel_to Time.utc(2026, 12, 10, 13)
    answer_with { weather(today: Date.new(2026, 12, 11), rainfall_mm: 0.0, time_zone: 'Pacific/Auckland', rain_probability: 80) }
    Time.use_zone('America/Los_Angeles') do
      @olive.update_columns(last_watered_at: Time.zone.local(2026, 12, 3, 12))
      RainCheckJob.perform_now
      assert_not_predicate @olive.reload, :left_to_rain?

      travel_to Time.zone.local(2026, 12, 11, 0, 30)
      assert_predicate @olive.reload, :left_to_rain?

      travel_to Time.zone.local(2026, 12, 11, 5)
      answer_with { weather(today: Date.new(2026, 12, 12), rainfall_mm: 0.0, time_zone: 'Pacific/Auckland', rain_probability: 10) }
      RainCheckJob.perform_now
      assert_not_predicate @olive.reload, :left_to_rain?
    end
  end

  test 'a location a day behind never holds' do
    @rosa.update_columns(timezone: 'Pacific/Auckland')
    travel_to Time.utc(2026, 12, 10, 16)
    answer_with { weather(today: Date.new(2026, 12, 10), rainfall_mm: 0.0, time_zone: 'America/Los_Angeles', rain_probability: 80) }

    Time.use_zone('Pacific/Auckland') do
      @olive.update_columns(last_watered_at: Time.zone.local(2026, 12, 4, 12))
      RainCheckJob.perform_now

      assert_equal Date.new(2026, 12, 10), @olive.space.reload.rain_expected_on
      assert_equal([:due_today, false], [@olive.reload.water_status, @olive.left_to_rain?])
    end
  end

  test 'holding takes the same queries however many plants are held' do
    answer_with { weather(rainfall_mm: 0.0, rain_probability: 80) }
    @olive.update_columns(last_watered_at: 7.days.ago)
    RainCheckJob.perform_now
    @rosa.update_columns(rain_checked_on: nil)
    one_held = count_queries { RainCheckJob.perform_now }
    Plant.where(space: @olive.space).update_all(last_watered_at: 7.days.ago)
    @rosa.update_columns(rain_checked_on: nil)

    assert_equal(one_held, count_queries { RainCheckJob.perform_now })
  end

  private def held
    [@olive.reload.left_to_rain?, plants(:basil).reload.left_to_rain?]
  end

  private def reminders(plant)
    plant.noticed_events.where('type LIKE ?', 'CareDue::%').order(:type).pluck(:type)
  end

  private def weather(today: Time.current.to_date, rainfall_mm: 6.8, time_zone: 'Atlantic/Reykjavik', rain_probability: 0)
    {
      today: today,
      time_zone: ActiveSupport::TimeZone[time_zone],
      days: { today - 1 => { rainfall_mm: rainfall_mm }, today => { rainfall_mm: 40.0, rain_probability: rain_probability } }
    }
  end

  private def answer_with(&answer)
    requests = @requests
    RainCheckJob.client_class = Class.new do
      define_singleton_method(:rain_by_date) do |latitude:, longitude:|
        requests << { latitude: latitude, longitude: longitude }
        answer.call(latitude)
      end
    end
  end

  private def give_johns_plants_rain
    users(:john).update_columns(latitude: 53.48, longitude: -2.24)
    spaces(:living_room).update_columns(category: 'outdoor')
    Plant.where(space: spaces(:living_room)).update_all(created_at: 60.days.ago, last_watered_at: 5.days.ago)
  end

  private def capture_log
    output = StringIO.new
    logger = Logger.new(output)
    Rails.logger.broadcast_to(logger)
    yield
    output.string
  ensure
    Rails.logger.stop_broadcasting_to(logger)
  end

  private def count_queries(&)
    count = 0
    ActiveSupport::Notifications.subscribed(->(*) { count += 1 }, 'sql.active_record', &)
    count
  end
end
