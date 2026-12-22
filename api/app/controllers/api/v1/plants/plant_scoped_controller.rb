# frozen_string_literal: true

module Api
  module V1
    module Plants
      class PlantScopedController < Api::V1::BaseController
        before_action :set_plant

        private def set_plant
          @plant = current_user.plants.find(params[:plant_id])
        end
      end
    end
  end
end
