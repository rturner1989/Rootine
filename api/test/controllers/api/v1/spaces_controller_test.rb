# frozen_string_literal: true

require 'test_helper'

# rubocop:disable-next Rails/SkipsModelValidations -- update_columns ages an anchor past the 12-month bound, which a validated save would refuse
class Api::V1::SpacesControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:john)
    @space = spaces(:living_room)
  end

  test 'index returns user spaces' do
    get api_v1_spaces_path,
      headers: auth_headers(@user),
      as: :json

    assert_response :ok
    json = response.parsed_body
    assert_equal 2, json.length
  end

  test 'index excludes other users spaces' do
    other = users(:jane)

    get api_v1_spaces_path,
      headers: auth_headers(other),
      as: :json

    json = response.parsed_body
    assert_equal 1, json.length
    assert_equal 'Kitchen', json[0]['name']
  end

  test 'index requires authentication' do
    get api_v1_spaces_path, as: :json

    assert_response :unauthorized
  end

  test 'show returns space' do
    get api_v1_space_path(@space),
      headers: auth_headers(@user),
      as: :json

    assert_response :ok
    json = response.parsed_body
    assert_equal 'Living Room', json['name']
  end

  test 'create with valid params' do
    post api_v1_spaces_path,
      headers: auth_headers(@user),
      params: { space: { name: 'Office', icon: 'desk' } },
      as: :json

    assert_response :created
    json = response.parsed_body
    assert_equal 'Office', json['name']
    assert_equal 'desk', json['icon']
  end

  test 'create with invalid params' do
    post api_v1_spaces_path,
      headers: auth_headers(@user),
      params: { space: { name: '' } },
      as: :json

    assert_response :unprocessable_entity
  end

  test 'create without open to rain follows the icon' do
    post api_v1_spaces_path,
      headers: auth_headers(@user),
      params: { space: { name: 'Glasshouse', icon: 'greenhouse', category: 'outdoor' } },
      as: :json

    assert_response :created
    assert_equal false, response.parsed_body['open_to_rain']
  end

  test 'create keeps the open to rain value it was sent' do
    post api_v1_spaces_path,
      headers: auth_headers(@user),
      params: { space: { name: 'Roofless', icon: 'greenhouse', category: 'outdoor', open_to_rain: true } },
      as: :json

    assert_response :created
    assert_equal true, response.parsed_body['open_to_rain']
  end

  test 'update changes open to rain' do
    patch api_v1_space_path(@space),
      headers: auth_headers(@user),
      params: { space: { open_to_rain: false } },
      as: :json

    assert_response :ok
    assert_equal false, response.parsed_body['open_to_rain']
    assert_not @space.reload.open_to_rain
  end

  test 'a null open to rain is refused on create and update' do
    post api_v1_spaces_path,
      headers: auth_headers(@user),
      params: { space: { name: 'Patio', icon: 'patio', open_to_rain: nil } },
      as: :json

    assert_response :unprocessable_content
    assert response.parsed_body['errors'].key?('open_to_rain')

    patch api_v1_space_path(@space),
      headers: auth_headers(@user),
      params: { space: { open_to_rain: nil } },
      as: :json

    assert_response :unprocessable_content
    assert response.parsed_body['errors'].key?('open_to_rain')
    assert @space.reload.open_to_rain
  end

  test 'update space' do
    patch api_v1_space_path(@space),
      headers: auth_headers(@user),
      params: { space: { name: 'Updated Space' } },
      as: :json

    assert_response :ok
    assert_equal 'Updated Space', @space.reload.name
  end

  test 'destroy space' do
    assert_difference('Space.count', -1) do
      delete api_v1_space_path(@space),
        headers: auth_headers(@user),
        as: :json
    end

    assert_response :no_content
  end

  test 'cannot access other users space' do
    users(:jane)
    other_space = spaces(:janes_kitchen)

    get api_v1_space_path(other_space),
      headers: auth_headers(@user),
      as: :json

    assert_response :not_found
  end

  test 'update env reschedules a plant whose anchor has aged past 12 months' do
    plant = plants(:sir_plantalot)
    plant.update_columns(last_watered_at: 13.months.ago)
    original_days = plant.calculated_watering_days

    patch api_v1_space_path(@space),
      headers: auth_headers(@user),
      params: { space: { light_level: 'bright', temperature_level: 'warm' } },
      as: :json

    assert_response :ok
    assert_not_equal original_days, plant.reload.calculated_watering_days
  end

  test 'cannot update another users space' do
    other_space = spaces(:janes_kitchen)

    patch api_v1_space_path(other_space), headers: auth_headers(@user), params: { space: { name: 'Mine now' } }, as: :json

    assert_response :not_found
    assert_equal 'Kitchen', other_space.reload.name
  end

  test 'cannot destroy another users space' do
    other_space = spaces(:janes_kitchen)

    assert_no_difference('Space.count') do
      delete api_v1_space_path(other_space), headers: auth_headers(@user), as: :json
    end

    assert_response :not_found
  end
end
