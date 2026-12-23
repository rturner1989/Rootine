# frozen_string_literal: true

require 'test_helper'

class SpeciesShapeTest < ActiveSupport::TestCase
  SEEDED_SHAPES = {
    'Aloe Vera' => 'rosette',
    'Boston Fern' => 'fern',
    'Cactus' => 'cactus',
    'Calathea' => 'leafy',
    'Fiddle Leaf Fig' => 'tree',
    'Jade Plant' => 'tree',
    'Monstera Deliciosa' => 'leafy',
    'Peace Lily' => 'leafy',
    'Philodendron' => 'leafy',
    'Pothos' => 'trailing',
    'Rubber Plant' => 'tree',
    'Snake Plant' => 'strappy',
    'Spider Plant' => 'strappy',
    'String of Pearls' => 'trailing',
    'ZZ Plant' => 'leafy'
  }.freeze

  EXAMPLE_NAME_COLUMN = 4

  # Runs the real seed file, so a seed added without a shape here fails.
  test 'every seeded species has its expected shape, by a rule rather than by default' do
    Species.destroy_all
    log = capture_log { capture_io { load Rails.root.join('db/seeds/species.rb') } }

    assert_equal SEEDED_SHAPES, Species.order(:common_name).to_h { |species| [species.common_name, species.shape] }.sort.to_h
    assert_no_match(/No shape for species/, log)
  end

  test 'every genus in the indoor catalogue has a shape' do
    names = file_fixture('indoor_genera.csv').readlines(chomp: true).drop(1).map { |line| line.split(',')[EXAMPLE_NAME_COLUMN] }

    assert_equal 154, names.size
    assert_empty(names.reject { |name| Species::Shape.match(scientific_name: name) })
  end

  test 'every table gives one of the eight shapes, and places a genus once' do
    given = [Species::Shape::EXCEPTIONS.values, Species::Shape::TYPES.values, Species::Shape::GENERA.keys, Species::Shape::FAMILIES.keys]
    genera = Species::Shape::GENERA.values.flatten

    assert_empty given.flatten.uniq - Species::SHAPES
    assert_empty(genera.tally.select { |_genus, count| count > 1 })
    assert_empty Species::Shape::EXCEPTIONS.keys.map { |name| name.split.first }.uniq - genera
  end

  test 'an exception beats its genus, a genus beats type, and type beats family' do
    assert_equal 'tree', shape(scientific_name: 'Ficus lyrata')
    assert_equal 'trailing', shape(scientific_name: 'Ficus pumila')
    assert_equal 'leafy', shape(scientific_name: 'Monstera deliciosa', plant_type: 'Vine')
    assert_equal 'trailing', shape(scientific_name: 'Unknownia', plant_type: 'Vine', family: 'Cactaceae')
    assert_equal 'cactus', shape(scientific_name: 'Unknownia', plant_type: 'Broadleaf evergreen', family: 'Cactaceae')
  end

  test 'type and family are read whatever their case' do
    assert_equal 'tree', shape(scientific_name: 'Unknownia', plant_type: ' palm or CYCAD ')
    assert_equal 'fern', shape(scientific_name: 'Unknownia', family: 'PTERIDACEAE')
  end

  test 'an unknown or missing name is leafy' do
    assert_equal 'leafy', shape(scientific_name: 'Unknownia mysteriosa')
    assert_equal 'leafy', shape(scientific_name: nil)
    assert_equal 'leafy', shape(scientific_name: '')
  end

  test 'case, cultivar names and hybrid signs do not change the shape' do
    assert_equal 'trailing', shape(scientific_name: 'ficus PUMILA')
    assert_equal 'trailing', shape(scientific_name: "Ficus pumila 'Minima'")
    assert_equal 'tree', shape(scientific_name: 'x Citrofortunella microcarpa')
    assert_equal 'tree', shape(scientific_name: '× Citrofortunella microcarpa')
    assert_equal 'tree', shape(scientific_name: '×Citrofortunella microcarpa')
    assert_equal shape(scientific_name: 'Fatshedera lizei'), shape(scientific_name: '× Fatshedera lizei')
  end

  test 'a hybrid sign after the genus does not hide an exception' do
    ['Tradescantia x andersoniana', 'Tradescantia × andersoniana', 'Tradescantia andersoniana'].each do |name|
      assert_equal 'strappy', shape(scientific_name: name), name
    end
  end

  # Placed only if the whole genus is read: "anthosoma" is not in the table.
  test 'a genus that starts with an x keeps it' do
    assert_equal %w[xanthosoma sagittifolium], Species::Shape.send(:name_words, 'Xanthosoma sagittifolium')
  end

  test 'a species no rule places is logged when its name is saved, once' do
    species = Species.new(common_name: 'Mystery', scientific_name: 'Unknownia', watering_frequency_days: 7)

    assert_match(/No shape for species \d+ \("Unknownia"/, capture_log { species.save! })
    assert_no_match(/No shape/, capture_log { species.update!(description: 'Still a mystery') })
  end

  test 'a species with no scientific name, or with a known one, is not logged' do
    log = capture_log do
      Species.create!(common_name: 'Nameless', watering_frequency_days: 7)
      Species.create!(common_name: 'Known', scientific_name: 'Hoya carnosa', watering_frequency_days: 7)
    end

    assert_no_match(/No shape/, log)
  end

  test 'as_json carries the shape, and neither family nor type' do
    payload = Species.new(common_name: 'Nameless', family: 'Cactaceae', plant_type: 'Cactus').as_json

    assert_equal 'cactus', payload[:shape]
    assert_equal 'leafy', Species.new(common_name: 'Nameless').as_json[:shape]
    assert_empty payload.keys & [:family, :plant_type]
  end

  private def shape(**)
    Species.new(**).shape
  end

  private def capture_log
    output = StringIO.new
    logger = ActiveSupport::Logger.new(output)
    Rails.logger.broadcast_to(logger)
    yield
    output.string
  ensure
    Rails.logger.stop_broadcasting_to(logger)
  end
end
