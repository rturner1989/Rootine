# frozen_string_literal: true

require_relative '../../cop_test_helper'

class RuboCop::Cop::Plantcare::CommentStandardsTest < ActiveSupport::TestCase
  include CopTestHelper

  def cop_class = RuboCop::Cop::Plantcare::CommentStandards

  test 'flags a comment between the entries of a multi-line hash' do
    assert_offense(<<~RUBY)
      TONES = {
        # mint is the default
        mint: 'a',
        coral: 'b',
      }.freeze
    RUBY
  end

  test 'flags trailing comments inside a multi-line array and argument list' do
    assert_offense(<<~RUBY, count: 2)
      KINDS = [
        'water', # most common
        'feed',
      ].freeze
      validates :name,
                presence: true, # required everywhere
                length: { maximum: 50 }
    RUBY
  end

  test 'allows one comment above the construct and comments on a single-line one' do
    assert_no_offense(<<~RUBY)
      # mint is the default tone
      TONES = {
        mint: 'a',
      }.freeze
      PAIR = { a: 1 } # inline is fine on one line
    RUBY
  end

  test 'allows comments inside a block or method body nested in a construct' do
    assert_no_offense(<<~RUBY)
      HANDLERS = {
        save: lambda do
          # the server stamps the time
          save!
        end,
      }.freeze
    RUBY
  end

  test 'allows comments inside a private def, whose call ends where the method does' do
    assert_no_offense(<<~RUBY)
      private def bump(current)
        return current if current.zero? # nothing to bump

        current + 1
      end
    RUBY
  end

  test 'allows magic comments and rubocop directives' do
    assert_no_offense(<<~RUBY)
      # frozen_string_literal: true

      LIMITS = {
        # rubocop:disable Style/NumericLiterals
        big: 100000,
        # rubocop:enable Style/NumericLiterals
      }.freeze
    RUBY
  end

  test 'flags ticket and PR references, banners and unowned to-dos' do
    assert_offense(<<~RUBY, count: 4)
      # added for TICKET-12
      # see PR #45
      # ======
      # TODO tidy this
      x = 1
    RUBY
  end

  test 'flags a labelled section banner but not prose that starts with an operator' do
    assert_offense("# --- Validations ---\nx = 1\n")
    assert_no_offense("# compares with\n# === when the types match\nx = 1\n")
  end

  test 'allows an owned to-do and a colour hex' do
    assert_no_offense(<<~RUBY)
      # TODO(rob): drop once the API ships totals
      # leaf-deep is #188633
      x = 1
    RUBY
  end
end
