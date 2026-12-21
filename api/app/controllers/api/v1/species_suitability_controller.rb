# frozen_string_literal: true

module Api
  module V1
    class SpeciesSuitabilityController < BaseController
      def show
        species = Species.find(params[:species_id])

        render json: { spaces: species.suitability_across(current_user.spaces.active) }
      end
    end
  end
end
