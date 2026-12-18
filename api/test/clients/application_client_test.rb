# frozen_string_literal: true

require 'test_helper'

class ApplicationClientTest < ActiveSupport::TestCase
  class SlowProviderClient < ApplicationClient
    BASE_URL = 'https://slow.example.test/v1'
    READ_TIMEOUT = 12

    def connection = @conn

    private def configure_connection(faraday)
      faraday.response :json
    end
  end

  test 'a client gets its own base URL and timeouts, falling back to the shared defaults' do
    connection = SlowProviderClient.new.connection

    assert_equal 'https://slow.example.test/v1', connection.url_prefix.to_s
    assert_equal ApplicationClient::OPEN_TIMEOUT, connection.options.open_timeout
    assert_equal 12, connection.options.read_timeout
  end

  test 'every client raises on error responses after its own middleware' do
    handlers = SlowProviderClient.new.connection.builder.handlers.map(&:klass)

    assert_equal [Faraday::Response::Json, Faraday::Response::RaiseError], handlers
  end

  test 'an injected connection is used as-is' do
    stub = Faraday.new

    assert_same stub, SlowProviderClient.new(connection: stub).connection
  end

  test 'the real clients keep their provider-specific timeouts' do
    assert_equal [3, 5], [OpenMeteoClient::OPEN_TIMEOUT, OpenMeteoClient::READ_TIMEOUT]
    assert_equal [3, 8], [PerenualClient::OPEN_TIMEOUT, PerenualClient::READ_TIMEOUT]
    assert_equal [5, 15], [RemoteImageClient::OPEN_TIMEOUT, RemoteImageClient::READ_TIMEOUT]
  end
end
