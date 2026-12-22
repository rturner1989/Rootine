# frozen_string_literal: true

require 'test_helper'

class Api::V1::Journal::EntriesControllerTest < ActionDispatch::IntegrationTest
  setup do
    @john = users(:john)
    @jane = users(:jane)
    @sir = plants(:sir_plantalot)
    @spike = plants(:spike)
  end

  test 'every action requires authentication' do
    entry = create_entry

    post api_v1_journal_entries_path, params: { journal_entry: { kind: 'problem', plant_id: @spike.id } }, as: :json
    assert_response :unauthorized
    patch api_v1_journal_entry_path(entry), params: { journal_entry: { body: 'Changed' } }, as: :json
    assert_response :unauthorized
    delete api_v1_journal_entry_path(entry), as: :json
    assert_response :unauthorized
  end

  test 'create saves each kind with the least it needs' do
    required = { 'note' => { body: 'Heating came on.' }, 'measurement' => { new_leaves: 1 } }

    JournalEntry::KINDS.each do |kind|
      create(kind: kind, plant_id: @spike.id, **required.fetch(kind, {}))

      assert_response :created, kind
      assert_equal kind, response.parsed_body['kind']
    end
  end

  test 'create answers in the shape the feed uses' do
    create(kind: 'measurement', plant_id: @sir.id, body: 'Moved closer to the window.', height_cm: 42.5, new_leaves: 2)

    assert_response :created
    created = response.parsed_body
    entry = @john.journal_entries.sole
    expected = {
      'id' => "entry-#{entry.id}",
      'entry_id' => entry.id,
      'kind' => 'measurement',
      'occurred_at' => entry.created_at.as_json,
      'plant' => {
        'id' => @sir.id,
        'nickname' => 'Sir Plantalot',
        'species' => { 'id' => @sir.species.id, 'common_name' => @sir.species.common_name, 'personality' => @sir.species.personality }
      },
      'body' => 'Moved closer to the window.',
      'height_cm' => 42.5,
      'new_leaves' => 2,
      'image_url' => nil,
      'photo_id' => nil
    }
    assert_equal expected, created

    get api_v1_journal_path(kinds: 'measurement'), headers: auth_headers(@john), as: :json
    assert_equal [created], response.parsed_body['entries']
  end

  test 'create is stamped now, whatever date and owner the request sends' do
    freeze_time do
      create(kind: 'problem', plant_id: @spike.id, created_at: 1.year.ago, occurred_at: 1.year.ago, user_id: @jane.id)

      assert_response :created
      assert_equal Time.current, @john.journal_entries.sole.created_at
    end
  end

  test 'create saves a whole-house note, with an empty plant and image counting as none' do
    create(kind: 'note', body: 'Heating came on.', plant_id: '', height_cm: '', new_leaves: '', image: '')

    assert_response :created
    assert_nil response.parsed_body['plant']
    assert_nil response.parsed_body['photo_id']
  end

  test 'create refuses what breaks the rules, on the field that breaks them' do
    [
      [{ kind: 'garden', plant_id: @spike.id }, ['kind']],
      [{ plant_id: @spike.id }, ['kind']],
      [{ kind: 'problem' }, ['plant']],
      [{ kind: 'note', body: '   ' }, ['body']],
      [{ kind: 'measurement', plant_id: @spike.id }, ['height_cm']],
      [{ kind: 'measurement', plant_id: @spike.id, height_cm: 1000 }, ['height_cm']],
      [{ kind: 'measurement', plant_id: @spike.id, new_leaves: 0 }, ['new_leaves']],
      [{ kind: 'pruned', plant_id: @spike.id, height_cm: 10, new_leaves: 1 }, %w[height_cm new_leaves]]
    ].each do |attributes, fields|
      assert_no_difference('JournalEntry.count') { create(**attributes) }

      assert_response :unprocessable_content
      assert_equal fields, response.parsed_body['errors'].keys, attributes
    end
  end

  test 'create on another persons plant, one that does not exist, or a list, is a 404' do
    [janes_plant.id, 0, [@spike.id]].each do |plant_id|
      assert_no_difference('JournalEntry.count') { create(kind: 'note', body: 'Mine now.', plant_id: plant_id) }

      assert_response :not_found
      assert_equal({ 'error' => 'Not found' }, response.parsed_body)
    end
  end

  test 'create saves the photo with the entry' do
    upload(:post, api_v1_journal_entries_path, kind: 'problem', plant_id: @spike.id, image: fixture_image)

    assert_response :created
    photo = @spike.plant_photos.sole
    assert_equal photo.id, response.parsed_body['photo_id']
    assert_equal photo.image_url, response.parsed_body['image_url']
    assert_equal @john.journal_entries.sole.created_at, photo.taken_at

    get response.parsed_body['image_url']
    assert_response :ok
  end

  test 'create with a rejected image saves nothing' do
    [
      [{ kind: 'note', body: 'Heating came on.', image: fixture_image }, "can't be added without a plant"],
      [{ kind: 'problem', plant_id: @spike.id, image: not_an_image }, 'must be a JPEG, PNG, WebP or HEIC image'],
      [{ kind: 'problem', plant_id: @spike.id, image: oversized_image }, 'must be smaller than 10MB'],
      [{ kind: 'problem', plant_id: @spike.id, image: 'not a file' }, 'is invalid']
    ].each do |attributes, message|
      assert_no_difference ['JournalEntry.count', 'PlantPhoto.count', 'ActiveStorage::Blob.count'] do
        upload(:post, api_v1_journal_entries_path, **attributes)
      end

      assert_response :unprocessable_content
      assert_equal({ 'image' => [message] }, response.parsed_body['errors'])
    end
  end

  test 'update changes the text, height and new leaves' do
    entry = create_entry(kind: 'measurement', height_cm: 10)

    update(entry, body: 'Taller.', height_cm: 12.5, new_leaves: 3)

    assert_response :ok
    assert_equal ['Taller.', 12.5, 3], response.parsed_body.values_at('body', 'height_cm', 'new_leaves')
    assert_equal ['Taller.', 12.5, 3], entry.reload.values_at(:body, :height_cm, :new_leaves)
  end

  test 'update clears a field with null or an empty string' do
    [nil, ''].each do |empty|
      entry = create_entry(kind: 'measurement', body: 'Taller.', height_cm: 10, new_leaves: 1)

      update(entry, body: empty, height_cm: empty)

      assert_response :ok
      assert_equal [nil, nil, 1], entry.reload.values_at(:body, :height_cm, :new_leaves)
    end
  end

  test 'update that leaves a note without text or a measurement without a value is refused' do
    note = create_entry(kind: 'note', body: 'Heating came on.')
    update(note, body: ' ')
    assert_response :unprocessable_content
    assert_equal ['body'], response.parsed_body['errors'].keys
    assert_equal 'Heating came on.', note.reload.body

    measurement = create_entry(kind: 'measurement', new_leaves: 1)
    update(measurement, new_leaves: nil)
    assert_response :unprocessable_content
    assert_equal ['height_cm'], response.parsed_body['errors'].keys
    assert_equal 1, measurement.reload.new_leaves
  end

  test 'update with only a kind or a plant changes nothing' do
    entry = create_entry(kind: 'problem', body: 'Brown tips.')
    before = entry.reload.attributes

    [{ kind: 'note' }, { plant_id: @sir.id }, { plant_id: janes_plant.id }].each do |attributes|
      update(entry, **attributes)

      assert_response :ok
      assert_equal before, entry.reload.attributes
    end
  end

  test 'update replaces the photo, and ignores an empty or null image' do
    entry = create_entry(image: fixture_image)
    old_photo = entry.plant_photo

    ['', nil].each do |empty|
      update(entry, image: empty)
      assert_response :ok
      assert_equal old_photo.id, response.parsed_body['photo_id']
    end

    upload(:patch, api_v1_journal_entry_path(entry), image: fixture_image)

    assert_response :ok
    photo = @spike.plant_photos.sole
    assert_not_equal old_photo.id, photo.id
    assert_equal photo.id, response.parsed_body['photo_id']
    assert_equal photo.image_url, response.parsed_body['image_url']
    assert_equal entry.reload.created_at, photo.taken_at
  end

  test 'update with a rejected image keeps the old photo and changes nothing else' do
    entry = create_entry(body: 'Brown tips.', image: fixture_image)

    [not_an_image, oversized_image].each do |image|
      upload(:patch, api_v1_journal_entry_path(entry), body: 'Worse.', image: image)

      assert_response :unprocessable_content
      assert_equal ['image'], response.parsed_body['errors'].keys
      assert_equal 'Brown tips.', entry.reload.body
      assert_equal [entry.plant_photo], @spike.plant_photos.to_a
    end
  end

  test 'deleting the photo through the plant leaves the entry with no image' do
    entry = create_entry(image: fixture_image)

    delete api_v1_plant_plant_photo_path(@spike, entry.plant_photo), headers: auth_headers(@john), as: :json
    assert_response :no_content

    get api_v1_journal_path(kinds: 'problem'), headers: auth_headers(@john), as: :json
    row = response.parsed_body['entries'].sole
    assert_equal [entry.id, nil, nil], row.values_at('entry_id', 'photo_id', 'image_url')
  end

  test 'destroy removes the entry and its photo' do
    entry = create_entry(image: fixture_image)

    assert_difference ['JournalEntry.count', 'PlantPhoto.count'], -1 do
      delete api_v1_journal_entry_path(entry), headers: auth_headers(@john), as: :json
    end

    assert_response :no_content
  end

  test 'changing or deleting another persons entry is a 404' do
    entry = create_entry(body: 'Brown tips.')

    patch api_v1_journal_entry_path(entry), headers: auth_headers(@jane), params: { journal_entry: { body: 'Hacked' } }, as: :json
    assert_response :not_found
    assert_no_difference('JournalEntry.count') do
      delete api_v1_journal_entry_path(entry), headers: auth_headers(@jane), as: :json
    end
    assert_response :not_found
    assert_equal 'Brown tips.', entry.reload.body
  end

  test 'deleting a plant and an account with entries works through the API' do
    create_entry(image: fixture_image)
    delete api_v1_plant_path(@spike), headers: auth_headers(@john), as: :json
    assert_response :no_content
    assert_empty @john.journal_entries.reload

    create_entry(plant: @sir, image: fixture_image)
    @john.journal_entries.create!(kind: 'note', body: 'Heating came on.')
    delete api_v1_profile_path, headers: auth_headers(@john), params: { current_password: 'greenthumb99' }, as: :json
    assert_response :no_content
    assert_empty JournalEntry.where(user_id: @john.id)
  end

  private def create(**attributes)
    post api_v1_journal_entries_path, headers: auth_headers(@john), params: { journal_entry: attributes }, as: :json
  end

  private def update(entry, **attributes)
    patch api_v1_journal_entry_path(entry), headers: auth_headers(@john), params: { journal_entry: attributes }, as: :json
  end

  private def upload(verb, path, **attributes)
    public_send(verb, path, headers: auth_headers(@john), params: { journal_entry: attributes })
  end

  private def create_entry(kind: 'problem', plant: @spike, **)
    @john.journal_entries.create!(kind: kind, plant: plant, **)
  end

  private def janes_plant
    @janes_plant ||= Plant.create!(space: spaces(:janes_kitchen), species: species(:monstera), nickname: 'Janes Monstera')
  end

  private def fixture_image
    fixture_file_upload('test_plant.jpg', 'image/jpeg')
  end

  private def not_an_image
    fixture_file_upload('tiny.gif', 'image/jpeg')
  end

  private def oversized_image
    Rack::Test::UploadedFile.new(
      StringIO.new(file_fixture('test_plant.jpg').binread + ('x' * PlantPhoto::IMAGE_MAX_BYTES)),
      'image/jpeg',
      original_filename: 'huge.jpg'
    )
  end
end
