# frozen_string_literal: true

# Turns yesterday's rain into waterings, for each person early in their own
# morning. Runs hourly via sidekiq-cron: every run takes whoever has reached
# User::RAIN_CHECK_HOUR and not been handled that day, so a late or missed run
# catches up.
class RainCheckJob < ApplicationJob
  queue_as :default

  # Lets tests swap in a fake, as WeatherController does.
  class << self
    attr_writer :client_class

    def client_class
      @client_class ||= OpenMeteoClient
    end
  end

  def perform
    User.reached_by_rain.find_each { |user| check(user) }
  end

  # Logs the error's class only: its message can quote the request, and with it
  # the person's coordinates.
  private def check(user)
    return unless user.claim_rain_check

    weather = self.class.client_class.rain_by_date(**user.weather_location.slice(:latitude, :longitude))
    RainDay.record_yesterday(user: user, weather: weather) if weather
  rescue StandardError => e
    Rails.logger.error("Rain check failed for user #{user.id}: #{e.class}")
  end
end
