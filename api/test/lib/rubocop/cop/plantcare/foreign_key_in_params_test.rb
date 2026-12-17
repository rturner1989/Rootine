# frozen_string_literal: true

require_relative '../../cop_test_helper'

class RuboCop::Cop::Plantcare::ForeignKeyInParamsTest < ActiveSupport::TestCase
  include CopTestHelper

  def cop_class = RuboCop::Cop::Plantcare::ForeignKeyInParams

  test 'flags a *_id expected without an except' do
    assert_offense("params.expect(plant: [:nickname, :space_id])\n")
  end

  test 'flags only the keys the except leaves behind' do
    assert_offense("params.expect(plant: [:species_id, :space_id, :nickname]).except(:space_id)\n")
  end

  test 'allows a *_id dropped by except' do
    assert_no_offense("params.expect(plant: [:species_id, :space_id, :nickname]).except(:space_id, :species_id)\n")
  end

  test 'allows an except further down the chain' do
    assert_no_offense("params.expect(plant: [:space_id]).to_h.except(:space_id)\n")
  end

  test 'ignores params without foreign keys' do
    assert_no_offense("params.expect(space: [:name, :icon])\n")
  end

  test 'can be allowed with a disable comment' do
    assert_no_offense(<<~RUBY)
      params.expect(token: [:device_id]) # rubocop:disable Plantcare/ForeignKeyInParams -- device_id is an opaque client string, not a key
    RUBY
  end
end
