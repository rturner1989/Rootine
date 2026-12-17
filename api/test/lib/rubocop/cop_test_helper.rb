# frozen_string_literal: true

require 'test_helper'
require_relative '../../../lib/rubocop/plantcare'

# Runs one project cop over a source string. raise_error surfaces a crashing
# cop as a test error; the RuboCop CLI would only log it and report nothing.
module CopTestHelper
  def offenses_for(source)
    config = RuboCop::Config.new({ cop_class.badge.to_s => { 'Enabled' => true } }, 'test/.rubocop.yml')
    processed = RuboCop::ProcessedSource.new(source, RUBY_VERSION.to_f)
    processed.config = config
    processed.registry = RuboCop::Cop::Registry.global
    team = RuboCop::Cop::Team.mobilize([cop_class], config, raise_error: true)
    team.investigate(processed).offenses.reject(&:disabled?)
  end

  def assert_offense(source, count: 1)
    assert_equal count, offenses_for(source).size, "Expected #{count} offense(s) in:\n#{source}"
  end

  def assert_no_offense(source)
    assert_empty offenses_for(source).map(&:message)
  end
end
