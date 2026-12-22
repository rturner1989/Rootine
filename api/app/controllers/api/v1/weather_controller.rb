# frozen_string_literal: true

module Api
  module V1
    class WeatherController < BaseController
      extend WeatherClientAccess

      CACHE_TTL = 30.minutes

      def show
        location = current_user.weather_location
        cache_key = "weather:#{location[:latitude].round(2)}:#{location[:longitude].round(2)}:v2"

        # skip_nil: a provider blip must not pin a 502 on everyone at these
        # coordinates for the whole TTL.
        payload = Rails.cache.fetch(cache_key, expires_in: CACHE_TTL, skip_nil: true) do
          self.class.client_class.forecast(latitude: location[:latitude], longitude: location[:longitude])
        end

        if payload
          render json: payload.merge(location_label: location[:label], location_is_default: location[:default])
        else
          render json: { error: 'Weather unavailable' }, status: :bad_gateway
        end
      end
    end
  end
end
