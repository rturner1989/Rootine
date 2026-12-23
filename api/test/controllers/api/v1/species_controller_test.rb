# frozen_string_literal: true

require 'test_helper'

class Api::V1::SpeciesControllerTest < ActionDispatch::IntegrationTest
  class PerenualBuilt < StandardError
  end

  setup do
    @user = users(:john)
    # show caches per-species community stats; clear so a mutated-then-read
    # species in any test can't pick up another test's cached aggregates.
    Rails.cache.clear
  end

  test 'index returns matching local species' do
    get api_v1_species_index_path(q: 'monstera'), headers: auth_headers(@user), as: :json

    assert_response :ok
    json = response.parsed_body
    assert(json.any? { |s| s['common_name'] == 'Monstera Deliciosa' })
  end

  test 'index returns popular species when q is blank' do
    get api_v1_species_index_path, headers: auth_headers(@user), as: :json

    assert_response :ok
    json = response.parsed_body
    names = json.pluck('common_name')
    assert_includes names, 'Monstera Deliciosa'
    assert_includes names, 'Snake Plant'
    assert_not_includes names, 'Cactus'
  end

  test 'index returns popular species when q is an empty string' do
    get api_v1_species_index_path(q: ''), headers: auth_headers(@user), as: :json

    assert_response :ok
    names = response.parsed_body.pluck('common_name')
    assert_includes names, 'Monstera Deliciosa'
  end

  test 'a local search returns saved species and never builds a Perenual client' do
    without_perenual_client do
      get api_v1_species_index_path(q: 'fern', scope: 'local'), headers: auth_headers(@user), as: :json
    end

    assert_response :ok
    assert_equal ['Community Fern'], response.parsed_body.pluck('common_name')
    assert_equal 'fern', response.parsed_body.first['shape']
  end

  test 'a local search for nothing is an empty list, and wins over browse and group' do
    [{}, { q: '' }, { browse: 1 }, { browse: 1, group: 'spaces' }].each do |params|
      get api_v1_species_index_path(scope: 'local', **params), headers: auth_headers(@user), as: :json

      assert_response :ok
      assert_equal [], response.parsed_body
    end

    get api_v1_species_index_path(scope: 'local', browse: 1, q: 'monstera'), headers: auth_headers(@user), as: :json
    assert_equal ['Monstera Deliciosa'], response.parsed_body.pluck('common_name')
  end

  test 'any other scope searches Perenual as before' do
    [{ scope: 'LOCAL' }, { scope: ['local'] }, { scope: 'everything' }].each do |params|
      without_perenual_client do
        assert_raises(PerenualBuilt) { get api_v1_species_index_path(q: 'fern', **params), headers: auth_headers(@user), as: :json }
      end
    end
  end

  test 'a local search requires authentication' do
    get api_v1_species_index_path(q: 'fern', scope: 'local'), as: :json

    assert_response :unauthorized
  end

  test 'index requires authentication' do
    get api_v1_species_index_path(q: 'monstera'), as: :json

    assert_response :unauthorized
  end

  test 'show returns species detail' do
    species = species(:monstera)

    get api_v1_species_path(species), headers: auth_headers(@user), as: :json

    assert_response :ok
    json = response.parsed_body
    assert_equal 'Monstera Deliciosa', json['common_name']
    assert_equal 'dramatic', json['personality']
  end

  test 'show returns not found for invalid id' do
    get api_v1_species_path(id: 999_999), headers: auth_headers(@user), as: :json

    assert_response :not_found
    assert_equal({ 'error' => 'Not found' }, response.parsed_body)
  end

  test 'a lookup saves nothing the request says about the species' do
    made_up = { common_name: 'Made up', scientific_name: 'Fictus', image_url: 'https://example.com/made-up.png' }

    without_perenual_key do
      assert_no_difference -> { Species.count } do
        get api_v1_species_path('lookup', perenual_id: 999_999, **made_up), headers: auth_headers(@user), as: :json
      end
    end

    assert_response :not_found
    assert_equal({ 'error' => 'Not found' }, response.parsed_body)
  end

  test 'a lookup for anything but a plain number is not found' do
    ['../../species-list?page=2', '12 3', 'fern'].each do |perenual_id|
      get api_v1_species_path('lookup', perenual_id: perenual_id), headers: auth_headers(@user), as: :json
      assert_response :not_found
    end

    get api_v1_species_path('lookup'), params: { perenual_id: ['12'] }, headers: auth_headers(@user)
    assert_response :not_found
  end

  test 'bare index still returns the popular payload for the onboarding picker' do
    get api_v1_species_index_path, headers: auth_headers(@user), as: :json

    assert response.parsed_body.is_a?(Array), 'bare index must stay the popular array shape'
  end

  test 'browse index returns ranked species plus facets' do
    get api_v1_species_index_path(browse: 1), headers: auth_headers(@user), as: :json

    body = response.parsed_body
    assert body.key?('species')
    assert body.key?('facets')
    assert_equal 'Community Fern', body['species'].first['common_name']
  end

  test 'browse index applies the pet_safe filter' do
    get api_v1_species_index_path(browse: 1, pet_safe: true), headers: auth_headers(@user), as: :json

    names = response.parsed_body['species'].pluck('common_name')
    assert_includes names, 'Cactus'
    assert_not_includes names, 'Monstera Deliciosa'
  end

  test 'browse index splits a comma-separated difficulty list' do
    %w[beginner intermediate advanced].each do |level|
      Species.create!(common_name: "#{level.capitalize} CtrlTest", watering_frequency_days: 7, personality: 'chill',
                      difficulty: level)
    end

    get api_v1_species_index_path(browse: 1, difficulty: 'beginner,advanced'), headers: auth_headers(@user), as: :json

    levels = response.parsed_body['species'].pluck('difficulty').uniq
    assert_includes levels, 'beginner'
    assert_includes levels, 'advanced'
    assert_not_includes levels, 'intermediate'
  end

  test 'show includes the community block' do
    get api_v1_species_path(species(:community_fern)), headers: auth_headers(@user), as: :json

    assert_equal 5, response.parsed_body['community']['grower_count']
  end

  test 'show omits community below the floor' do
    get api_v1_species_path(species(:monstera)), headers: auth_headers(@user), as: :json

    assert_nil response.parsed_body['community']
  end

  test 'grouped browse returns a group per active space with fitting species' do
    get api_v1_species_index_path(browse: 1, group: 'spaces'), headers: auth_headers(@user), as: :json

    body = response.parsed_body
    assert body.key?('groups')
    space_names = body['groups'].map { |group| group['space']['name'] }
    assert_includes space_names, 'Living Room'
  end

  test 'grouped browse excludes archived spaces' do
    archived_space = @user.spaces.create!(name: 'Spare Room', archived_at: Time.current)

    get api_v1_species_index_path(browse: 1, group: 'spaces'), headers: auth_headers(@user), as: :json

    names = response.parsed_body['groups'].map { |group| group['space']['name'] }
    assert_not_includes names, archived_space.name
  end

  test 'grouped browse applies filters within each group' do
    get api_v1_species_index_path(browse: 1, group: 'spaces', pet_safe: true), headers: auth_headers(@user), as: :json

    body = response.parsed_body
    all_species = body['groups'].flat_map { |group| group['species'] }
    assert(all_species.none? { |species| species['pet_safe'] == false })
  end

  # Unauthenticated on purpose: Rack::Attack counts the request before the
  # controller rejects it, so the throttle is exercised without a real
  # Perenual call.
  test 'searches and perenual lookups are throttled per IP' do
    with_throttling do
      15.times { get api_v1_species_index_path(q: 'fern'), as: :json }
      15.times { get api_v1_species_path('lookup', perenual_id: 42), as: :json }
      assert_response :unauthorized

      get api_v1_species_index_path(q: 'fern'), as: :json

      assert_response :too_many_requests
    end
  end

  test 'local species reads do not count toward the Perenual throttle' do
    with_throttling do
      31.times { get api_v1_species_path(species(:monstera)), as: :json }

      assert_response :unauthorized
    end
  end

  # PerenualClient answers nil without a key, so no request leaves the test.end

  private def without_perenual_client
    PerenualClient.define_singleton_method(:new) { |**| raise PerenualBuilt }
    yield
  ensure
    PerenualClient.singleton_class.remove_method(:new)
  end
end
