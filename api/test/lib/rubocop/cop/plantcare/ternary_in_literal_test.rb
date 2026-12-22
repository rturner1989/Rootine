# frozen_string_literal: true

require_relative '../../cop_test_helper'

class RuboCop::Cop::Plantcare::TernaryInLiteralTest < ActiveSupport::TestCase
  include CopTestHelper

  def cop_class = RuboCop::Cop::Plantcare::TernaryInLiteral

  test 'flags a ternary as a hash value' do
    assert_offense("{ date: date, state: date == today ? :due : :scheduled }\n")
  end

  test 'flags a ternary as an array element' do
    assert_offense("[label, temp ? temp.round : nil]\n")
  end

  test 'flags a ternary in parentheses or a splat' do
    assert_offense(<<~RUBY, count: 3)
      { state: (due ? :due : :scheduled) }
      [*(due ? overdue : scheduled)]
      { id: id, **(due ? { state: :due } : {}) }
    RUBY
  end

  test 'flags a literal passed as an argument, but not a keyword argument' do
    assert_offense("render json: { state: due ? :due : :scheduled }\n")
    assert_no_offense("card(state: due ? :due : :scheduled)\n")
  end

  test 'allows the name on the line above' do
    assert_no_offense(<<~RUBY)
      state = due ? :due : :scheduled
      { date: date, state: state }
    RUBY
  end

  test 'allows a ternary inside a block or a call that builds the value' do
    assert_no_offense(<<~RUBY)
      { states: dates.map { |date| date == today ? :due : :scheduled } }
      [format_temperature(temp ? temp.round : 0)]
    RUBY
  end

  test 'allows a multi-line if as a value' do
    assert_no_offense(<<~RUBY)
      {
        state: if due
                 :due
               else
                 :scheduled
               end
      }
    RUBY
  end
end
