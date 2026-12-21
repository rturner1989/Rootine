# frozen_string_literal: true

require 'test_helper'

# rubocop:disable-next Rails/SkipsModelValidations -- update_columns seeds calculated schedule values directly so tests don't have to round-trip through Plant#calculate_schedule
class Api::V1::DashboardControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:john)
  end

  test 'requires authentication' do
    get api_v1_dashboard_path, as: :json

    assert_response :unauthorized
  end

  test 'returns stats for current user' do
    get api_v1_dashboard_path, headers: auth_headers(@user), as: :json

    assert_response :ok
    json = response.parsed_body
    assert_equal 3, json['stats']['total_plants']
    assert_equal 2, json['stats']['total_spaces']
  end

  test 'total_spaces leaves out archived spaces' do
    @user.spaces.create!(name: 'Old shed', archived_at: 1.day.ago)

    get api_v1_dashboard_path, headers: auth_headers(@user), as: :json

    assert_equal 2, response.parsed_body['stats']['total_spaces']
  end

  test 'returns only the fields Today reads' do
    get api_v1_dashboard_path, headers: auth_headers(@user), as: :json

    assert_response :ok
    json = response.parsed_body
    assert_equal %w[plants_needing_feeding plants_needing_water stats streak tasks tasks_by_day], json.keys.sort
    assert_equal %w[care_current current], json['streak'].keys.sort
    assert_equal %w[total_plants total_spaces], json['stats'].keys.sort
  end

  test 'its plant lists carry health_state and care_due' do
    get api_v1_dashboard_path, headers: auth_headers(@user), as: :json

    wilty = response.parsed_body['plants_needing_water'].find { |plant| plant['nickname'] == 'Wilty' }
    assert_equal ['struggling', %w[water feed]], wilty.values_at('health_state', 'care_due')
  end

  test 'returns overdue plants in plants_needing_water' do
    get api_v1_dashboard_path, headers: auth_headers(@user), as: :json

    json = response.parsed_body
    nicknames = json['plants_needing_water'].pluck('nickname')
    assert_includes nicknames, 'Wilty'
  end

  test 'excludes healthy plants from plants_needing_water' do
    get api_v1_dashboard_path, headers: auth_headers(@user), as: :json

    json = response.parsed_body
    nicknames = json['plants_needing_water'].pluck('nickname')
    assert_not_includes nicknames, 'Sir Plantalot'
  end

  test 'returns overdue feeding plants' do
    get api_v1_dashboard_path, headers: auth_headers(@user), as: :json

    json = response.parsed_body
    nicknames = json['plants_needing_feeding'].pluck('nickname')
    assert_includes nicknames, 'Wilty'
  end

  test 'scopes to current user only' do
    other = users(:jane)

    get api_v1_dashboard_path, headers: auth_headers(other), as: :json

    json = response.parsed_body
    assert_equal 0, json['stats']['total_plants']
    assert_equal 1, json['stats']['total_spaces']
  end

  test 'tasks payload returns rituals due today by default' do
    plant = @user.plants.first
    plant.update!(last_watered_at: 10.days.ago)
    plant.update_columns(calculated_watering_days: 7)

    get api_v1_dashboard_path, headers: auth_headers(@user), as: :json

    assert_response :ok
    tasks = response.parsed_body['tasks']
    water_task = tasks.find { |task| task['kind'] == 'water' && task['plant_id'] == plant.id }
    assert_not_nil water_task
    assert_equal 'overdue', water_task['due_state']
  end

  test 'tasks payload honours date param to preview future days' do
    plant = @user.plants.first
    plant.update!(last_watered_at: 1.day.ago)
    plant.update_columns(calculated_watering_days: 5)

    get api_v1_dashboard_path(date: (Date.current + 6.days).to_s), headers: auth_headers(@user), as: :json

    tasks = response.parsed_body['tasks']
    water_task = tasks.find { |task| task['kind'] == 'water' && task['plant_id'] == plant.id }
    assert_not_nil water_task
  end

  test 'tasks_by_day exposes counts for the next 7 days' do
    get api_v1_dashboard_path, headers: auth_headers(@user), as: :json

    by_day = response.parsed_body['tasks_by_day']
    assert_equal 7, by_day.size
    today_key = Date.current.to_s
    assert_kind_of Integer, by_day[today_key]['water']
    assert_kind_of Integer, by_day[today_key]['feed']
  end

  test 'a plant watered at 23:00 on a 1-day interval needs water at 08:00 the next morning' do
    travel_to Time.zone.local(2026, 6, 10, 8, 0) do
      plant = plants(:sir_plantalot)
      plant.update_columns(last_watered_at: Time.zone.local(2026, 6, 9, 23, 0), calculated_watering_days: 1)

      get api_v1_dashboard_path, headers: auth_headers(@user), as: :json

      json = response.parsed_body
      assert_includes json['plants_needing_water'].pluck('nickname'), plant.nickname
      assert_includes json['tasks'].pluck('id'), "plant-#{plant.id}-water"
    end
  end

  test "today is the user's calendar day, not the server's" do
    @user.update!(timezone: 'Pacific/Auckland')

    travel_to Time.utc(2026, 6, 10, 13, 0) do
      get api_v1_dashboard_path, headers: auth_headers(@user), as: :json

      assert_equal '2026-06-11', response.parsed_body['tasks_by_day'].keys.first
    end
  end

  test "the login streak ticks over at the user's midnight" do
    @user.update!(timezone: 'Pacific/Auckland')
    @user.update_columns(last_login_on: Date.new(2026, 6, 10), current_login_streak_days: 3)

    travel_to Time.utc(2026, 6, 10, 13, 0) do
      get api_v1_dashboard_path, headers: auth_headers(@user), as: :json
    end

    assert_equal Date.new(2026, 6, 11), @user.reload.last_login_on
    assert_equal 4, @user.current_login_streak_days
  end
end
