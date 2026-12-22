# frozen_string_literal: true

require 'test_helper'

class SpeciesCommunityTest < ActiveSupport::TestCase
  # community_stats caches per species id and the test-env cache persists
  # across tests in a process — clear it so one test's aggregates can't leak.
  setup { Rails.cache.clear }

  test 'community_stats is nil below the grower floor' do
    # monstera has a single grower in fixtures — under the floor.
    assert_nil species(:monstera).community_stats
  end

  test 'community_stats reports aggregates once the floor is met' do
    stats = species(:community_fern).community_stats

    assert_not_nil stats
    assert_equal 5, stats[:grower_count]
    assert_equal 10, stats[:median_watering_days]
    assert_equal 'medium', stats[:typical_light]
    assert_equal 80, stats[:kept_on_schedule_pct]
  end

  test 'the watering interval counts a gap only when a person watered at both ends' do
    fern = plants(:fern_a)
    CareLog.where(plant: Plant.where(species: species(:community_fern))).destroy_all
    water(fern, days_ago: 30)
    water(fern, days_ago: 26)
    rain_day = users(:grower_a).rain_days.create!(fell_on: 20.days.ago, rainfall_mm: 6.8, occurred_at: 20.days.ago)
    water(fern, days_ago: 20, rain_day: rain_day)
    water(fern, days_ago: 1)

    assert_equal 4, species(:community_fern).community_stats[:median_watering_days]
  end

  test 'the grower floor is exactly five' do
    assert_equal 5, Species::COMMUNITY_MIN_GROWERS
  end

  test 'untrackable plants do not inflate kept_on_schedule_pct' do
    # A sixth grower whose plant has no computed schedule (nil
    # calculated_watering_days → :unknown status). Plant's create callbacks
    # normally fill both fields, so force the gap with update_column to model
    # the state the guard defends against. It must not be scored as "on
    # schedule": fixtures give 4/5 tracked ferns on schedule = 80%, and the
    # untrackable one must keep the tracked denominator at 5 — so the number
    # stays 80, not rise.
    space = spaces(:janes_kitchen)
    plant = space.plants.create!(species: species(:community_fern), nickname: 'Untrackable', calculated_watering_days: 14)
    # Deliberately skip callbacks — normal creation fills the schedule, and
    # we need the nil-schedule (:unknown) state the guard defends against.
    plant.update_column(:calculated_watering_days, nil) # rubocop:disable Rails/SkipsModelValidations

    assert_equal :unknown, plant.reload.water_status
    assert_equal 80, species(:community_fern).community_stats[:kept_on_schedule_pct]
  end

  private def water(plant, days_ago:, rain_day: nil)
    plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: days_ago.days.ago, rain_day: rain_day)
  end
end
