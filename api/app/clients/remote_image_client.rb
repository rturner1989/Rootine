# frozen_string_literal: true

# Fetches a remote image's bytes for Species#copy_remote_image. Runs in a
# job, but a hung host still ties up a Sidekiq thread, so it times out.
class RemoteImageClient
  # Worth another attempt later: rate limiting (Wikimedia 429s a burst of
  # backfill copies), the host erroring, or the network. Anything else, such
  # as an expired link's 403, will fail the same way every time.
  class TransientError < StandardError; end

  TRANSIENT_ERRORS = [Faraday::TooManyRequestsError, Faraday::ServerError, Faraday::ConnectionFailed].freeze

  # Seconds.
  OPEN_TIMEOUT = 5
  READ_TIMEOUT = 15
  # Wikimedia refuses requests without a descriptive User-Agent.
  USER_AGENT = 'PlantCare/1.0 (species image cache)'

  def initialize(connection: nil)
    @conn = connection || build_connection
  end

  # { body:, content_type: }, or nil when the host refuses for good.
  def download(url)
    response = @conn.get(url)
    { body: response.body, content_type: response.headers['content-type'] }
  rescue *TRANSIENT_ERRORS => e
    raise TransientError, "#{url}: #{e.message}"
  rescue Faraday::Error => e
    Rails.logger.warn("Image download failed for #{url}: #{e.message}")
    nil
  end

  private def build_connection
    Faraday.new(request: { open_timeout: OPEN_TIMEOUT, read_timeout: READ_TIMEOUT }, headers: { 'User-Agent' => USER_AGENT }) do |f|
      f.response :raise_error
    end
  end
end
