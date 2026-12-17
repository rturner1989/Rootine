# frozen_string_literal: true

require 'test_helper'

class SidekiqWebTest < ActionDispatch::IntegrationTest
  test 'the Sidekiq dashboard is not mounted outside development without credentials' do
    get '/sidekiq'

    assert_response :not_found
  end
end
