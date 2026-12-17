# frozen_string_literal: true

require_relative '../../cop_test_helper'

class RuboCop::Cop::Plantcare::LocaleValidationMessageTest < ActiveSupport::TestCase
  include CopTestHelper

  def cop_class = RuboCop::Cop::Plantcare::LocaleValidationMessage

  test 'flags an interpolated string passed to errors.add' do
    assert_offense(<<~'RUBY')
      record.errors.add(attribute, "must be smaller than #{max}MB")
    RUBY
  end

  test 'flags a plain string passed to errors.add' do
    assert_offense("errors.add(:space, 'is archived')\n")
  end

  test 'flags a string message: option on errors.add' do
    assert_offense("errors.add(:space, :invalid, message: 'is archived')\n")
  end

  test 'flags an interpolated message: in validates' do
    assert_offense(<<~'RUBY')
      validates :name, length: { maximum: 40, message: "is over #{MAX}" }
    RUBY
  end

  test 'allows locale symbols with interpolation options' do
    assert_no_offense(<<~RUBY)
      record.errors.add(attribute, :image_too_large, max_megabytes: 5)
      validates :acquired_at, comparison: { less_than_or_equal_to: -> { Date.current }, message: :in_future }
    RUBY
  end
end
