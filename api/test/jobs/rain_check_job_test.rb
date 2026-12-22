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

  private def weather(today: Time.current.to_date, rainfall_mm: 6.8, time_zone: 'Atlantic/Reykjavik')
    { today: today, time_zone: ActiveSupport::TimeZone[time_zone], days: { today - 1 => { rainfall_mm: rainfall_mm }, today => { rainfall_mm: 40.0 } } }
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
