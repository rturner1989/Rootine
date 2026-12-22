# frozen_string_literal: true

require 'test_helper'

class Api::V1::SpeciesSuitabilityControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:john)
  end

  test 'show returns a verdict for each space' do
    spaces(:bedroom).update!(light_level: 'bright', humidity_level: 'humid')

    get api_v1_species_suitability_path(species(:monstera)), headers: auth_headers(@user), as: :json

    assert_response :ok
    assert_equal(
      {
        'spaces' => [
          { 'space' => space_json(spaces(:bedroom).reload), 'fit' => 'fits', 'light' => 'ok', 'humidity' => 'ok' },
          { 'space' => space_json(spaces(:living_room)), 'fit' => 'could_work', 'light' => 'too_dark', 'humidity' => 'ok' }
        ]
      },
      response.parsed_body
    )
  end

  test 'show leaves out archived spaces' do
    @user.spaces.create!(name: 'Spare Room', archived_at: Time.current)

    get api_v1_species_suitability_path(species(:monstera)), headers: auth_headers(@user), as: :json

    assert_equal ['Bedroom', 'Living Room'], space_names
  end

  test "show leaves out another user's spaces" do
    get api_v1_species_suitability_path(species(:monstera)), headers: auth_headers(users(:jane)), as: :json

    assert_equal ['Kitchen'], space_names
  end

  test 'show returns an empty list for a user with no spaces' do
    newcomer = User.create!(name: 'Newcomer', email: 'newcomer@example.com', password: 'greenthumb99')

    get api_v1_species_suitability_path(species(:monstera)), headers: auth_headers(newcomer), as: :json

    assert_response :ok
    assert_equal({ 'spaces' => [] }, response.parsed_body)
  end

  test 'show returns not found for a species outside the local catalogue' do
    get api_v1_species_suitability_path(999_999), headers: auth_headers(@user), as: :json

    assert_response :not_found
    assert_equal({ 'error' => 'Not found' }, response.parsed_body)
  end

  test 'show requires authentication' do
    get api_v1_species_suitability_path(species(:monstera)), as: :json

    assert_response :unauthorized
  end

  test 'show answers for a stale Perenual species without calling Perenual' do
    stale = Species.create!(common_name: 'Fiddle Leaf Fig', watering_frequency_days: 7, source: Species::PERENUAL_SOURCE, external_id: '4242')

    without_perenual do
      get api_v1_species_suitability_path(stale), headers: auth_headers(@user), as: :json
    end

    assert_response :ok
    assert_predicate stale.reload, :stale_details?
  end

  private def space_json(space)
    JSON.parse(space.to_json)
  end

  private def space_names
    response.parsed_body['spaces'].map { |verdict| verdict['space']['name'] }
  end

  private def without_perenual
    PerenualClient.define_singleton_method(:new) { |**| raise 'Perenual must not be called' }
    yield
  ensure
    PerenualClient.singleton_class.remove_method(:new)
  end
end
