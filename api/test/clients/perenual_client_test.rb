# frozen_string_literal: true

require 'test_helper'

class PerenualClientTest < ActiveSupport::TestCase
  test 'build_species captures the raw pet-toxicity boolean' do
    data = { 'id' => 99, 'common_name' => 'Test Fern', 'poisonous_to_pets' => 1 }

    species = PerenualClient.new.build_species(data)

    assert_equal true, species.poisonous_to_pets
  end

  test 'build_species leaves poisonous_to_pets nil when Perenual omits it' do
    data = { 'id' => 99, 'common_name' => 'Mystery Plant' }

    species = PerenualClient.new.build_species(data)

    assert_nil species.poisonous_to_pets
  end

  test 'build_species keeps the family and type as sent, and nil when they are blank' do
    known = PerenualClient.new.build_species('id' => 1, 'common_name' => 'Fern', 'family' => 'Pteridaceae', 'type' => 'Fern')
    blank = PerenualClient.new.build_species('id' => 2, 'common_name' => 'Mystery', 'family' => '', 'type' => nil)

    assert_equal %w[Pteridaceae Fern], [known.family, known.plant_type]
    assert_equal [nil, nil], [blank.family, blank.plant_type]
  end

  test 'toxicity reads non-toxic when Perenual sends 0 (Ruby 0 is truthy)' do
    data = { 'id' => 99, 'common_name' => 'Safe Plant', 'poisonous_to_pets' => 0, 'poisonous_to_humans' => 0 }

    species = PerenualClient.new.build_species(data)

    assert_equal 'Non-toxic', species.toxicity
    assert_not_includes species.care_tips, 'Keep away from pets'
  end

  test 'toxicity reads toxic when Perenual sends 1' do
    data = { 'id' => 99, 'common_name' => 'Spiky', 'poisonous_to_pets' => 1, 'poisonous_to_humans' => 0 }

    species = PerenualClient.new.build_species(data)

    assert_equal 'Toxic to pets', species.toxicity
    assert_includes species.care_tips, 'Keep away from pets'
  end

  test 'a searched species can still be described after the search itself has expired' do
    body = { data: [
      { id: 501, common_name: 'Gardenia', scientific_name: ['Gardenia jasminoides'] },
      { id: 502, common_name: 'Rose', scientific_name: ['Rosa (group)'] }
    ] }
    connection = Faraday.new(url: PerenualClient::BASE_URL) do |faraday|
      faraday.response :json
      faraday.adapter(:test) do |stub|
        stub.get('/api/v2/species-list') { [200, { 'Content-Type' => 'application/json' }, body.to_json] }
      end
    end
    client = PerenualClient.new(connection: connection)
    Rails.cache.clear

    client.search('gardenia')
    travel PerenualClient::SEARCH_TTL + 1.hour

    assert_equal 'Gardenia', client.summary('501')['common_name']
    assert_nil client.summary('502')
    assert_nil client.summary('503')
  ensure
    Rails.cache.clear
  end

  test 'a failed call keeps the API key out of the log' do
    output = StringIO.new
    logger = Logger.new(output)
    Rails.logger.broadcast_to(logger)
    failing = Faraday.new(url: PerenualClient::BASE_URL, params: { key: 'secret-key' }) do |faraday|
      faraday.response :raise_error
      faraday.adapter(:test) do |stub|
        stub.get('/api/v2/species-list') { [500, {}, ''] }
        stub.get('/api/v2/species/details/501') { [500, {}, ''] }
      end
    end
    client = PerenualClient.new(connection: failing)

    assert_empty client.search('gardenia')
    assert_nil client.details('501')

    assert_match(/Perenual search failed/, output.string)
    assert_match(/Perenual details failed for 501/, output.string)
    assert_no_match(/secret-key/, output.string)
  ensure
    Rails.logger.stop_broadcasting_to(logger)
  end
end
