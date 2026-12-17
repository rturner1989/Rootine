# frozen_string_literal: true

require_relative '../../cop_test_helper'

class RuboCop::Cop::Plantcare::NoSkipBeforeActionTest < ActiveSupport::TestCase
  include CopTestHelper

  def cop_class = RuboCop::Cop::Plantcare::NoSkipBeforeAction

  test 'flags skip_before_action' do
    assert_offense(<<~RUBY)
      class TokensController < ApplicationController
        skip_before_action :authenticate!
      end
    RUBY
  end

  test 'flags the after and around variants too' do
    assert_offense(<<~RUBY, count: 2)
      class TokensController < ApplicationController
        skip_after_action :log
        skip_around_action :wrap
      end
    RUBY
  end

  test 'allows a plain before_action' do
    assert_no_offense(<<~RUBY)
      class PlantsController < BaseController
        before_action :set_plant
      end
    RUBY
  end
end
