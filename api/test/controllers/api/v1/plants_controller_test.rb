# frozen_string_literal: true

require 'test_helper'

# rubocop:disable-next Rails/SkipsModelValidations -- update_columns ages an anchor past the 12-month bound, which a validated save would refuse
class Api::V1::PlantsControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:john)
    @plant = plants(:sir_plantalot)
    @space = spaces(:living_room)
    @species = species(:monstera)
  end

  test 'index returns user plants' do
    get api_v1_plants_path, headers: auth_headers(@user), as: :json

    assert_response :ok
    json = response.parsed_body
    assert(json.any? { |p| p['nickname'] == 'Sir Plantalot' })
  end

  test 'index filters by space' do
    get api_v1_plants_path(space_id: @space.id), headers: auth_headers(@user), as: :json

    json = response.parsed_body
    assert(json.all? { |p| p['space']['id'] == @space.id })
  end

  test 'index excludes other users plants' do
    other = users(:jane)

    get api_v1_plants_path, headers: auth_headers(other), as: :json

    json = response.parsed_body
    assert_empty json
  end

  test 'index requires authentication' do
    get api_v1_plants_path, as: :json

    assert_response :unauthorized
  end

  test 'show returns plant with species and status' do
    get api_v1_plant_path(@plant), headers: auth_headers(@user), as: :json

    assert_response :ok
    json = response.parsed_body
    assert_equal 'Sir Plantalot', json['nickname']
    assert json['species'].present?
    assert json['water_status'].present?
  end

  test 'index, show, create and update carry health_state and care_due' do
    @plant.update!(last_watered_at: 8.days.ago)

    get api_v1_plants_path, headers: auth_headers(@user), as: :json
    listed = response.parsed_body.find { |plant| plant['id'] == @plant.id }
    assert_equal ['struggling', ['water']], listed.values_at('health_state', 'care_due')

    get api_v1_plant_path(@plant), headers: auth_headers(@user), as: :json
    assert_equal ['struggling', ['water']], response.parsed_body.values_at('health_state', 'care_due')

    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { last_watered_at: Time.current.iso8601 } }, as: :json
    assert_equal ['thriving', []], response.parsed_body.values_at('health_state', 'care_due')

    post api_v1_plants_path, headers: auth_headers(@user),
      params: { plant: { space_id: @space.id, species_id: @species.id, nickname: 'New Plant' } }, as: :json
    assert_equal ['thriving', []], response.parsed_body.values_at('health_state', 'care_due')
  end

  test 'create with species calculates schedule from space env' do
    @space.update!(light_level: 'bright', temperature_level: 'warm', humidity_level: 'average')

    post api_v1_plants_path, headers: auth_headers(@user),
      params: {
        plant: {
          space_id: @space.id,
          species_id: @species.id,
          nickname: 'New Plant'
        }
      }, as: :json

    assert_response :created
    json = response.parsed_body
    assert json['calculated_watering_days'].present?
    assert json['calculated_watering_days'] < @species.watering_frequency_days
  end

  test 'create without species works' do
    post api_v1_plants_path, headers: auth_headers(@user),
      params: {
        plant: {
          space_id: @space.id,
          nickname: 'Mystery Plant'
        }
      }, as: :json

    assert_response :created
    json = response.parsed_body
    assert_equal 'Mystery Plant', json['nickname']
    assert_nil json['calculated_watering_days']
  end

  test 'create sets last_watered_at to now if not provided' do
    post api_v1_plants_path, headers: auth_headers(@user),
      params: {
        plant: {
          space_id: @space.id,
          species_id: @species.id,
          nickname: 'Fresh Plant'
        }
      }, as: :json

    assert_response :created
    json = response.parsed_body
    assert json['last_watered_at'].present?
  end

  test 'create accepts client-provided last_watered_at + last_fed_at' do
    watered = 3.days.ago.iso8601
    fed = 10.days.ago.iso8601

    post api_v1_plants_path, headers: auth_headers(@user),
      params: {
        plant: {
          space_id: @space.id,
          species_id: @species.id,
          nickname: 'Anchored Plant',
          last_watered_at: watered,
          last_fed_at: fed
        }
      }, as: :json

    assert_response :created
    json = response.parsed_body
    assert_in_delta Time.zone.parse(watered).to_i, Time.zone.parse(json['last_watered_at']).to_i, 1
    assert_in_delta Time.zone.parse(fed).to_i, Time.zone.parse(json['last_fed_at']).to_i, 1
  end

  test 'create stores acquired_at so the plant can predate the app' do
    acquired = 2.years.ago.to_date

    post api_v1_plants_path, headers: auth_headers(@user),
      params: { plant: { space_id: @space.id, species_id: @species.id, nickname: 'Heirloom', acquired_at: acquired.iso8601 } },
      as: :json

    assert_response :created
    assert_equal acquired.iso8601, response.parsed_body['acquired_at']
  end

  test 'create with a blank acquired_at leaves it unset' do
    post api_v1_plants_path, headers: auth_headers(@user),
      params: { plant: { space_id: @space.id, species_id: @species.id, nickname: 'Brand New', acquired_at: nil } },
      as: :json

    assert_response :created
    assert_nil response.parsed_body['acquired_at']
  end

  test 'create rejects a future acquired_at' do
    post api_v1_plants_path, headers: auth_headers(@user),
      params: { plant: { space_id: @space.id, species_id: @species.id, nickname: 'Not Yet', acquired_at: (Date.current + 1).iso8601 } },
      as: :json

    assert_response :unprocessable_content
    assert_equal ["can't be in the future"], response.parsed_body['errors']['acquired_at']
  end

  test 'create rejects future-dated last_watered_at' do
    post api_v1_plants_path, headers: auth_headers(@user),
      params: {
        plant: {
          space_id: @space.id,
          species_id: @species.id,
          nickname: 'Time Traveller',
          last_watered_at: 1.day.from_now.iso8601
        }
      }, as: :json

    assert_response :unprocessable_content
    assert response.parsed_body['errors']['last_watered_at'].present?
  end

  test 'create rejects last_watered_at older than 12 months' do
    post api_v1_plants_path, headers: auth_headers(@user),
      params: {
        plant: {
          space_id: @space.id,
          species_id: @species.id,
          nickname: 'Ancient Plant',
          last_watered_at: 13.months.ago.iso8601
        }
      }, as: :json

    assert_response :unprocessable_content
    assert response.parsed_body['errors']['last_watered_at'].present?
  end

  test 'create accepts nil last_fed_at for non-feeding species' do
    air_plant = species(:air_plant)

    # No last_fed_at: an air plant has no feeding cycle.
    post api_v1_plants_path, headers: auth_headers(@user),
      params: {
        plant: {
          space_id: @space.id,
          species_id: air_plant.id,
          nickname: 'Tilly',
          last_watered_at: 1.day.ago.iso8601
        }
      }, as: :json

    assert_response :created
    json = response.parsed_body
    assert_nil json['last_fed_at']
  end

  test 'create with invalid space returns not found' do
    post api_v1_plants_path, headers: auth_headers(@user),
      params: { plant: { space_id: 999_999, nickname: 'Lost Plant' } }, as: :json

    assert_response :not_found
  end

  test 'create refuses an archived space' do
    archived_space = @user.spaces.create!(name: 'Spare Room', archived_at: 1.day.ago)

    assert_no_difference 'Plant.count' do
      post api_v1_plants_path, headers: auth_headers(@user),
        params: { plant: { space_id: archived_space.id, nickname: 'Hidden Plant' } }, as: :json
    end

    assert_response :unprocessable_content
    assert_equal [I18n.t('activerecord.errors.models.plant.attributes.space.archived')],
      response.parsed_body['errors']['space']
  end

  test "create in another user's space returns not found" do
    assert_no_difference 'Plant.count' do
      post api_v1_plants_path, headers: auth_headers(@user),
        params: { plant: { space_id: spaces(:janes_kitchen).id, nickname: 'Stray Plant' } }, as: :json
    end

    assert_response :not_found
    assert_equal({ 'error' => 'Not found' }, response.parsed_body)
  end

  test 'create without a space returns not found' do
    post api_v1_plants_path, headers: auth_headers(@user), params: { plant: { nickname: 'Lost Plant' } }, as: :json

    assert_response :not_found
  end

  test 'create with a list of space ids returns not found' do
    assert_no_difference 'Plant.count' do
      post api_v1_plants_path, headers: auth_headers(@user),
        params: { plant: { space_id: [@space.id], nickname: 'Twice Placed' } }, as: :json
    end

    assert_response :not_found
  end

  test 'update plant' do
    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { nickname: 'Sir Plantalot Jr' } }, as: :json

    assert_response :ok
    assert_equal 'Sir Plantalot Jr', @plant.reload.nickname
  end

  test 'update moves the plant into another of the users spaces' do
    bedroom = spaces(:bedroom)

    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { space_id: bedroom.id } }, as: :json

    assert_response :ok
    assert_equal bedroom, @plant.reload.space
    assert_equal bedroom.id, response.parsed_body['space_id']
  end

  test 'moving a plant recalculates its schedule from the new space env' do
    bright_room = spaces(:bedroom)
    bright_room.update!(light_level: 'bright')
    expected_days = (@species.watering_frequency_days * (1.0 + Space::LIGHT_MODIFIERS['bright'])).round

    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { space_id: bright_room.id } }, as: :json

    assert_response :ok
    assert_equal expected_days, @plant.reload.calculated_watering_days
  end

  test 'moving a plant updates both spaces plants_count' do
    bedroom = spaces(:bedroom)
    Space.reset_counters(@space.id, :plants)
    Space.reset_counters(bedroom.id, :plants)

    assert_difference -> { @space.reload.plants_count } => -1, -> { bedroom.reload.plants_count } => 1 do
      patch api_v1_plant_path(@plant), headers: auth_headers(@user),
        params: { plant: { space_id: bedroom.id } }, as: :json
    end

    assert_response :ok
  end

  test 'saving with the same space reschedules nothing and leaves counts alone' do
    Space.reset_counters(@space.id, :plants)
    @plant.update_column(:calculated_watering_days, 99) # rubocop:disable Rails/SkipsModelValidations

    assert_no_difference -> { @space.reload.plants_count } do
      patch api_v1_plant_path(@plant), headers: auth_headers(@user),
        params: { plant: { space_id: @space.id, nickname: 'Same Room' } }, as: :json
    end

    assert_response :ok
    assert_equal 99, @plant.reload.calculated_watering_days
  end

  test 'cannot move a plant into another users space' do
    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { space_id: spaces(:janes_kitchen).id, nickname: 'Smuggled' } }, as: :json

    assert_response :not_found
    @plant.reload
    assert_equal @space, @plant.space
    assert_equal 'Sir Plantalot', @plant.nickname
  end

  test 'cannot move a plant with a list of space ids' do
    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { space_id: [spaces(:bedroom).id] } }, as: :json

    assert_response :not_found
    assert_equal @space, @plant.reload.space
  end

  test 'cannot move a plant into an archived space' do
    archived = @user.spaces.create!(name: 'Spare room', category: 'indoor', archived_at: Time.current)

    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { space_id: archived.id } }, as: :json

    assert_response :unprocessable_content
    assert response.parsed_body['errors']['space'].present?
    assert_equal @space, @plant.reload.space
  end

  test 'updating space env recalculates schedules of plants in that space' do
    original_days = @plant.calculated_watering_days

    patch api_v1_space_path(@space), headers: auth_headers(@user),
      params: { space: { light_level: 'bright', temperature_level: 'warm' } }, as: :json

    assert_response :ok
    assert_not_equal original_days, @plant.reload.calculated_watering_days
  end

  test 'destroy removes plant' do
    assert_difference('Plant.count', -1) do
      delete api_v1_plant_path(@plant), headers: auth_headers(@user), as: :json
    end

    assert_response :no_content
  end

  test 'cannot access other users plant' do
    other = users(:jane)

    get api_v1_plant_path(@plant), headers: auth_headers(other), as: :json

    assert_response :not_found
  end

  test 'update renames a plant whose anchor has aged past 12 months' do
    @plant.update_columns(last_watered_at: 13.months.ago)

    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { nickname: 'Old Faithful' } }, as: :json

    assert_response :ok
    assert_equal 'Old Faithful', @plant.reload.nickname
  end

  test 'update rejects a future last_watered_at' do
    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { last_watered_at: 1.day.from_now.iso8601 } }, as: :json

    assert_response :unprocessable_content
    assert response.parsed_body['errors']['last_watered_at'].present?
  end

  test 'update rejects a future acquired_at' do
    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { acquired_at: (Date.current + 1).iso8601 } }, as: :json

    assert_response :unprocessable_content
    assert_equal ["can't be in the future"], response.parsed_body['errors']['acquired_at']
  end

  test 'update sets and clears acquired_at' do
    acquired = 3.years.ago.to_date

    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { acquired_at: acquired.iso8601 } }, as: :json

    assert_response :ok
    assert_equal acquired, @plant.reload.acquired_at

    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { acquired_at: nil } }, as: :json

    assert_response :ok
    assert_nil @plant.reload.acquired_at
  end

  test 'update rejects a last_watered_at older than 12 months' do
    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { last_watered_at: 13.months.ago.iso8601 } }, as: :json

    assert_response :unprocessable_content
    assert response.parsed_body['errors']['last_watered_at'].present?
  end

  test 'update can move last_watered_at backwards' do
    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { last_watered_at: 10.days.ago.iso8601 } }, as: :json

    assert_response :ok
    assert_equal 'overdue', response.parsed_body['water_status']
  end

  test 'create with an unknown species is a 422 on species' do
    assert_no_difference('Plant.count') do
      post api_v1_plants_path, headers: auth_headers(@user),
        params: { plant: { space_id: @space.id, species_id: Species.maximum(:id) + 1, nickname: 'Ghost' } }, as: :json
    end

    assert_response :unprocessable_content
    assert_equal ["isn't in the catalogue"], response.parsed_body['errors']['species']
  end

  test 'update changes the species' do
    cactus = species(:cactus)

    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { species_id: cactus.id } }, as: :json

    assert_response :ok
    assert_equal cactus, @plant.reload.species
  end

  test 'update with an unknown species is a 422 and leaves the plant alone' do
    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { species_id: Species.maximum(:id) + 1, nickname: 'Renamed' } }, as: :json

    assert_response :unprocessable_content
    assert_equal ["isn't in the catalogue"], response.parsed_body['errors']['species']
    assert_equal species(:monstera), @plant.reload.species
    assert_not_equal 'Renamed', @plant.nickname
  end

  test 'update with a list of species ids is a 422 and leaves the plant alone' do
    patch api_v1_plant_path(@plant), headers: auth_headers(@user),
      params: { plant: { species_id: [species(:cactus).id] } }, as: :json

    assert_response :unprocessable_content
    assert_equal ["isn't in the catalogue"], response.parsed_body['errors']['species']
    assert_equal species(:monstera), @plant.reload.species
  end

  test 'cannot update another users plant' do
    patch api_v1_plant_path(@plant), headers: auth_headers(users(:jane)), params: { plant: { nickname: 'Stolen' } }, as: :json

    assert_response :not_found
    assert_equal 'Sir Plantalot', @plant.reload.nickname
  end

  test 'cannot destroy another users plant' do
    assert_no_difference('Plant.count') do
      delete api_v1_plant_path(@plant), headers: auth_headers(users(:jane)), as: :json
    end

    assert_response :not_found
  end

  # rubocop:disable-next Rails/SkipsModelValidations -- states the hold directly
  test 'index and show say which plants are left to the rain, with no query per plant' do
    travel_to Time.utc(2026, 12, 10, 8) do
      headers = auth_headers(users(:rosa))
      Plant.where(id: plants(:olive)).update_all(last_watered_at: 7.days.ago)
      get api_v1_plants_path, headers: headers, as: :json
      none_held = count_queries { get api_v1_plants_path, headers: headers, as: :json }
      spaces(:rosas_patio).update_columns(rain_expected_on: Date.current)

      with_a_hold = count_queries { get api_v1_plants_path, headers: headers, as: :json }

      assert_equal none_held, with_a_hold
      assert_equal({ 'Olive' => true, 'Basil' => false }, response.parsed_body.to_h { |plant| plant.values_at('nickname', 'left_to_rain') })

      get api_v1_plant_path(plants(:olive)), headers: headers, as: :json
      assert_equal([true, [], 'thirsty', 'due_today'], response.parsed_body.values_at('left_to_rain', 'care_due', 'health_state', 'water_status'))
    end
  end

  test 'index carries a photo, with no query per plant' do
    headers = auth_headers(@user)
    first, *others = @user.plants.order(:id)
    2.times { add_photo(first) }
    get api_v1_plants_path, headers: headers, as: :json
    one_with_photos = count_queries { get api_v1_plants_path, headers: headers, as: :json }

    others.each { |plant| 2.times { add_photo(plant) } }
    all_with_photos = count_queries { get api_v1_plants_path, headers: headers, as: :json }

    assert_equal one_with_photos, all_with_photos
    assert_equal(%w[own own own], response.parsed_body.map { |plant| plant['photo']['source'] })
  end

  test 'show, create and update carry a photo' do
    @species.update_columns(image_url: 'https://perenual.com/monstera.jpg')
    from_species = { 'source' => 'species', 'url' => 'https://perenual.com/monstera.jpg' }
    headers = auth_headers(@user)

    get api_v1_plant_path(@plant), headers: headers, as: :json
    assert_equal from_species, response.parsed_body['photo']

    patch api_v1_plant_path(@plant), params: { plant: { nickname: 'Monty' } }, headers: headers, as: :json
    assert_equal from_species, response.parsed_body['photo']

    post api_v1_plants_path, params: { plant: { nickname: 'New', space_id: @space.id, species_id: @species.id } }, headers: headers, as: :json
    assert_response :created
    assert_equal from_species, response.parsed_body['photo']
  end

  private def add_photo(plant)
    plant.plant_photos.create!(image: fixture_file_upload('test_plant.jpg', 'image/jpeg'))
  end

  private def count_queries(&)
    count = 0
    ActiveSupport::Notifications.subscribed(->(*) { count += 1 }, 'sql.active_record', &)
    count
  end
end
