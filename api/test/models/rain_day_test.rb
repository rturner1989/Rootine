# frozen_string_literal: true

require 'test_helper'

class RainDayTest < ActiveSupport::TestCase
  setup do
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

  private def create_rain_day(user)
    user.rain_days.create!(fell_on: Date.yesterday, rainfall_mm: 6.8, occurred_at: Date.yesterday.noon)
  end

  private def water(plant)
    plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: @rain_day.occurred_at, rain_day: @rain_day)
  end
end
