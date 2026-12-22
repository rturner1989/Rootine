# frozen_string_literal: true

module Api
  module V1
    class RainDaysController < BaseController
      def destroy
        current_user.rain_days.undismissed.find(params[:id]).dismiss!

        head :no_content
      end
    end
  end
end
