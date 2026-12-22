# frozen_string_literal: true

require 'test_helper'

class SpaceTest < ActiveSupport::TestCase
  setup do
    @user = users(:john)
  end

  test 'valid space' do
    space = @user.spaces.new(name: 'Conservatory')
    assert space.valid?
  end

  test 'requires name' do
    space = @user.spaces.new(name: '')
    assert_not space.valid?
    assert_includes space.errors[:name], "can't be blank"
  end

  test 'requires user' do
    space = Space.new(name: 'Living Room')
    assert_not space.valid?
  end

  test 'accepts icon from the allowed set' do
    Space::ICONS.each_with_index do |icon, i|
      space = @user.spaces.new(name: "Space #{i}", icon: icon)
      assert space.valid?, "expected #{icon} to be a valid icon"
    end
  end

  test 'rejects unknown icon' do
    space = @user.spaces.new(name: 'Any', icon: 'spaceship')
    assert_not space.valid?
    assert_includes space.errors[:icon], 'is not included in the list'
  end

  test 'allows blank icon' do
    space = @user.spaces.new(name: 'Any', icon: nil)
    assert space.valid?
  end

  test 'name must be unique per user (case-insensitive)' do
    duplicate = @user.spaces.new(name: 'Living Room')
    assert_not duplicate.valid?
    assert_includes duplicate.errors[:name], 'has already been taken'

    different_case = @user.spaces.new(name: 'living room')
    assert_not different_case.valid?
    assert_includes different_case.errors[:name], 'has already been taken'
  end

  test 'same name allowed for different users' do
    # john's fixture has a Living Room; jane should still be able to name
    # one "Living Room" for herself.
    other_space = users(:jane).spaces.new(name: 'Living Room')
    assert other_space.valid?
  end

  test 'destroying a space destroys the care-due events and notifications of every plant in it' do
    space = @user.spaces.create!(name: 'Sunroom')
    plants = Array.new(2) do |index|
      plant = space.plants.create!(nickname: "Overdue #{index}", species: species(:monstera))
      plant.update_columns(last_watered_at: 40.days.ago, calculated_watering_days: 7) # rubocop:disable Rails/SkipsModelValidations
      plant
    end
    NotificationsSweeperJob.perform_now
    water_due_ids = @user.notifications.joins(:event)
                         .where(noticed_events: { type: 'CareDue::WaterNotifier', record_id: plants.map(&:id) })
                         .ids
    assert_equal 2, water_due_ids.size

    space.destroy!

    assert_not Noticed::Event.exists?(record_type: 'Plant', record_id: plants.map(&:id))
    assert_not Noticed::Notification.exists?(id: water_due_ids)
  end

  test 'PRESETS only reference allowed icons' do
    Space::PRESETS.each do |preset|
      assert_includes Space::ICONS, preset[:icon]
    end
  end

  test 'only the greenhouse preset starts closed to rain' do
    closed = Space::PRESETS.reject { |preset| preset[:open_to_rain] }

    assert_equal ['Greenhouse'], closed.pluck(:name)
  end

  test 'a new space starts closed to rain only with the greenhouse icon' do
    assert_not @user.spaces.create!(name: 'Glasshouse', icon: 'greenhouse').reload.open_to_rain
    assert @user.spaces.create!(name: 'Patio', icon: 'patio').reload.open_to_rain
    assert @user.spaces.create!(name: 'No icon').reload.open_to_rain
  end

  test 'a value that was given wins over the icon, even when it matches the default' do
    assert @user.spaces.create!(name: 'Roofless', icon: 'greenhouse', open_to_rain: true).reload.open_to_rain
    assert_not @user.spaces.create!(name: 'Covered', icon: 'patio', open_to_rain: false).reload.open_to_rain
  end

  test 'changing the icon later leaves open to rain alone' do
    space = @user.spaces.create!(name: 'Patio', icon: 'patio')

    space.update!(icon: 'greenhouse')

    assert space.reload.open_to_rain
  end

  test 'closing a space to rain, making it indoor or archiving it forgets the expected rain for good' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      [
        [{ open_to_rain: false }, { open_to_rain: true }],
        [{ category: 'indoor' }, { category: 'outdoor' }],
        [{ archived_at: Time.current }, { archived_at: nil }]
      ].each_with_index do |(closing, reopening), index|
        space = @user.spaces.create!(name: "Yard #{index}", category: 'outdoor', rain_expected_on: Date.current)
        assert_predicate space, :rain_expected?

        space.update!(closing)
        assert_not_predicate space, :rain_expected?
        space.update!(reopening)
        assert_not_predicate space.reload, :rain_expected?
      end
    end
  end

  test 'renaming a space keeps its expected rain' do
    space = @user.spaces.create!(name: 'Yard', category: 'outdoor', rain_expected_on: Date.current)

    space.update!(name: 'Back yard', light_level: 'bright')

    assert_equal Date.current, space.reload.rain_expected_on
  end

  test 'a mark left on a space rain cannot reach means nothing, and is not in the response' do
    space = @user.spaces.create!(name: 'Yard', category: 'outdoor')
    # rubocop:disable-next Rails/SkipsModelValidations -- states a mark the callback would have cleared
    space.update_columns(open_to_rain: false, rain_expected_on: Date.current)

    assert_not_predicate space, :rain_expected?
    assert_not_includes space.as_json.keys, :rain_expected_on
  end

  test 'a space with plants cannot be archived' do
    space = spaces(:living_room)

    assert_not space.archive
    assert_includes space.errors[:base], I18n.t('activerecord.errors.models.space.has_plants')
    assert_nil space.reload.archived_at
  end

  test 'an empty space can be archived and restored' do
    space = @user.spaces.create!(name: 'Spare Room')

    assert space.archive
    assert space.reload.archived?
    assert space.unarchive
    assert_not space.reload.archived?
  end

  test 'an archived space that has plants can still be restored' do
    space = spaces(:living_room)
    space.update_column(:archived_at, 1.day.ago) # rubocop:disable Rails/SkipsModelValidations -- the guard now forbids this state; it predates the guard

    assert space.unarchive
    assert_not space.reload.archived?
  end
end
