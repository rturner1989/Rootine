# frozen_string_literal: true

class RainDayNotifier < ApplicationNotifier
  JOURNAL_URL = '/journal'

  required_params :rain_day_id, :fell_on, :plant_count, :rainfall_mm

  notification_methods do
    def title
      "Rain watered #{params[:plant_count]} #{'plant'.pluralize(params[:plant_count])}"
    end

    # Names the date, never "yesterday": a note can sit unread for days.
    def meta
      rainfall = ActiveSupport::NumberHelper.number_to_rounded(
        params[:rainfall_mm], precision: 1, strip_insignificant_zeros: true
      )
      "#{params[:fell_on].strftime('%a %-d %b')} · #{rainfall} mm"
    end

    def url
      plant_id = only_plant_id
      plant_id ? "/plants/#{plant_id}" : JOURNAL_URL
    end

    # Read from the watering, which goes when its plant does, so the note never
    # links to a deleted plant.
    private def only_plant_id
      return unless params[:plant_count] == 1

      CareLog.where(rain_day_id: params[:rain_day_id]).pick(:plant_id)
    end
  end
end
