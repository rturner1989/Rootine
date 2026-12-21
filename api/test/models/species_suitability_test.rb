# frozen_string_literal: true

require 'test_helper'

class SpeciesSuitabilityTest < ActiveSupport::TestCase
  LIGHT_NEEDS = { 'low' => 'low', 'medium' => 'low_to_bright', 'bright' => 'bright_direct' }.freeze
  HUMIDITY_NEEDS = { 'dry' => 'low', 'average' => 'average', 'humid' => 'high' }.freeze

  def species_needing(light: 'medium', humidity: 'average')
    Species.new(light_requirement: LIGHT_NEEDS.fetch(light), humidity_preference: HUMIDITY_NEEDS.fetch(humidity))
  end

  def space_with(light: 'medium', humidity: 'average', name: 'Den')
    Space.new(name: name, light_level: light, humidity_level: humidity)
  end

  {
    'low' => { 'low' => 'ok', 'medium' => 'ok', 'bright' => 'ok' },
    'medium' => { 'low' => 'too_dark', 'medium' => 'ok', 'bright' => 'ok' },
    'bright' => { 'low' => 'too_dark', 'medium' => 'too_dark', 'bright' => 'ok' }
  }.each do |need, verdicts|
    verdicts.each do |level, verdict|
      test "a species needing #{need} light finds a #{level} light space #{verdict}" do
        assert_equal verdict, species_needing(light: need).suitability_for(space_with(light: level))[:light]
      end
    end
  end

  {
    'dry' => { 'dry' => 'ok', 'average' => 'ok', 'humid' => 'too_humid' },
    'average' => { 'dry' => 'ok', 'average' => 'ok', 'humid' => 'ok' },
    'humid' => { 'dry' => 'too_dry', 'average' => 'ok', 'humid' => 'ok' }
  }.each do |need, verdicts|
    verdicts.each do |level, verdict|
      test "a species needing #{need} air finds a space with #{level} air #{verdict}" do
        assert_equal verdict, species_needing(humidity: need).suitability_for(space_with(humidity: level))[:humidity]
      end
    end
  end

  test 'the tier drops once for each condition that is off' do
    species = species_needing(light: 'bright', humidity: 'humid')

    assert_equal 'fits', species.suitability_for(space_with(light: 'bright', humidity: 'humid'))[:fit]
    assert_equal 'could_work', species.suitability_for(space_with(light: 'low', humidity: 'humid'))[:fit]
    assert_equal 'could_work', species.suitability_for(space_with(light: 'bright', humidity: 'dry'))[:fit]
    assert_equal 'would_struggle', species.suitability_for(space_with(light: 'low', humidity: 'dry'))[:fit]
  end

  test 'a species with no recorded needs is judged as medium light and average humidity' do
    verdict = Species.new.suitability_for(space_with(light: 'low', humidity: 'dry'))

    assert_equal 'too_dark', verdict[:light]
    assert_equal 'ok', verdict[:humidity]
  end

  test 'temperature does not affect the verdict' do
    verdicts = Space::TEMPERATURE_MODIFIERS.keys.map do |temperature|
      space = space_with
      space.temperature_level = temperature
      species_needing.suitability_for(space).except(:space)
    end

    assert_equal 1, verdicts.uniq.size
  end

  test 'spaces come back best tier first, then by name ignoring case' do
    spaces = [
      space_with(name: 'Cellar', light: 'low', humidity: 'dry'),
      space_with(name: 'Bathroom', light: 'low', humidity: 'humid'),
      space_with(name: 'Zen room', light: 'bright', humidity: 'humid'),
      space_with(name: 'attic', light: 'bright', humidity: 'dry')
    ]

    ranked = species_needing(light: 'bright', humidity: 'humid').suitability_across(spaces)

    assert_equal(['Zen room', 'attic', 'Bathroom', 'Cellar'], ranked.map { |verdict| verdict[:space].name })
    assert_equal %w[fits could_work could_work would_struggle], ranked.pluck(:fit)
  end
end
