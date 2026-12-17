# frozen_string_literal: true

require_relative '../../cop_test_helper'

class RuboCop::Cop::Plantcare::DuplicateBeforeActionTest < ActiveSupport::TestCase
  include CopTestHelper

  def cop_class = RuboCop::Cop::Plantcare::DuplicateBeforeAction

  test 'flags a second before_action for the same method' do
    assert_offense(<<~RUBY)
      class PlantsController < BaseController
        before_action :set_space, only: [:create]
        before_action :set_plant
        before_action :set_space, only: [:update], if: :moving?
      end
    RUBY
  end

  test 'flags a repeat inside a multi-callback declaration' do
    assert_offense(<<~RUBY)
      class PlantsController < BaseController
        before_action :set_space, :set_plant
        before_action :set_plant
      end
    RUBY
  end

  test 'allows distinct callbacks' do
    assert_no_offense(<<~RUBY)
      class PlantsController < BaseController
        before_action :set_space, only: [:create, :update], if: :space_given?
        before_action :set_plant, only: [:show]
      end
    RUBY
  end

  test 'does not compare callbacks across classes' do
    assert_no_offense(<<~RUBY)
      class PlantsController < BaseController
        before_action :set_plant
      end

      class PhotosController < BaseController
        before_action :set_plant
      end
    RUBY
  end
end
