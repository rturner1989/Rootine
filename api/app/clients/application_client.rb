# frozen_string_literal: true

# Shared Faraday wiring for the app's outbound HTTP clients. Each client sets
# its own BASE_URL and timeouts, because only it knows how long its provider
# may take, and adds its middleware in #configure_connection. Tests pass a
# stubbed connection instead.
class ApplicationClient
  BASE_URL = nil

  # Seconds. A new client fails fast unless it says otherwise: a hung provider
  # would otherwise hold a web request or a Sidekiq thread open.
  OPEN_TIMEOUT = 3
  READ_TIMEOUT = 8

  def initialize(connection: nil)
    @conn = connection || build_connection
  end

  private def build_connection
    Faraday.new(url: self.class::BASE_URL, request: { open_timeout: self.class::OPEN_TIMEOUT, read_timeout: self.class::READ_TIMEOUT }) do |faraday|
      configure_connection(faraday)
      faraday.response :raise_error
    end
  end

  private def configure_connection(_faraday)
  end
end
