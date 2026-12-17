# frozen_string_literal: true

require_relative '../../cop_test_helper'

class RuboCop::Cop::Plantcare::CrudControllerActionsTest < ActiveSupport::TestCase
  include CopTestHelper

  def cop_class = RuboCop::Cop::Plantcare::CrudControllerActions

  test 'flags a public action that is not CRUD' do
    assert_offense(<<~RUBY)
      class SpacesController < BaseController
        def index
        end

        def archive
        end
      end
    RUBY
  end

  test 'allows the seven REST actions' do
    assert_no_offense(<<~RUBY)
      class SpacesController < BaseController
        def index; end
        def show; end
        def new; end
        def create; end
        def edit; end
        def update; end
        def destroy; end
      end
    RUBY
  end

  test 'allows inline private helpers' do
    assert_no_offense(<<~RUBY)
      class SpacesController < BaseController
        def show
        end

        private def set_space
        end
      end
    RUBY
  end

  test 'allows helpers after a bare private keyword' do
    assert_no_offense(<<~RUBY)
      class SpacesController < BaseController
        def show
        end

        private

        def set_space
        end
      end
    RUBY
  end

  test 'flags methods after an explicit public keyword' do
    assert_offense(<<~RUBY)
      class SpacesController < BaseController
        private

        def set_space
        end

        public

        def archive
        end
      end
    RUBY
  end

  test 'ignores class-level methods' do
    assert_no_offense(<<~RUBY)
      class WeatherController < BaseController
        class << self
          def client_class
          end
        end

        def self.cache_key
        end

        def show
        end
      end
    RUBY
  end
end
