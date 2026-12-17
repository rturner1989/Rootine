# frozen_string_literal: true

require_relative '../../cop_test_helper'

class RuboCop::Cop::Plantcare::EnvBooleanCompareTest < ActiveSupport::TestCase
  include CopTestHelper

  def cop_class = RuboCop::Cop::Plantcare::EnvBooleanCompare

  test 'flags ENV[] compared to a boolean string' do
    assert_offense("enabled = ENV['FORCE_SSL'] == 'true'\n")
  end

  test 'flags ENV.fetch, reversed operands and !=' do
    assert_offense(<<~RUBY, count: 3)
      ENV.fetch('A', 'false') == 'true'
      '1' == ENV['B']
      ENV['C'] != 'false'
    RUBY
  end

  test 'allows the boolean caster' do
    assert_no_offense("ActiveModel::Type::Boolean.new.cast(ENV.fetch('FORCE_SSL', false))\n")
  end

  test 'allows comparing ENV to a non-boolean string' do
    assert_no_offense("ENV['RAILS_LOG_LEVEL'] == 'debug'\n")
  end
end
