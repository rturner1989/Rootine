# frozen_string_literal: true

module Api
  module V1
    class PlantsController < BaseController
      before_action :set_plant, only: [:show, :update, :destroy]
      before_action :set_space, only: [:create, :update], if: :space_given?
      before_action :set_species, only: [:create, :update], if: :species_given?

      def index
        plants = current_user.plants.includes(:space, species: { image_attachment: :blob }).in_space(params[:space_id])

        render json: plants
      end

      def show
        render json: @plant
      end

      def create
        plant = @space.plants.new(plant_params)
        plant.species = @species if @species

        if plant.save
          render json: plant, status: :created
        else
          render json: { errors: plant.errors.messages }, status: :unprocessable_content
        end
      end

      def update
        @plant.space = @space if @space
        @plant.species = @species if @species

        if @plant.update(plant_params)
          render json: @plant
        else
          render json: { errors: @plant.errors.messages }, status: :unprocessable_content
        end
      end

      def destroy
        @plant.destroy!
        head :no_content
      end

      private def set_space
        @space = current_user.spaces.find_by(id: params.dig(:plant, :space_id))
        render json: { error: 'Space not found' }, status: :not_found unless @space
      end

      # Create always needs a space; update only moves the plant when one is sent.
      private def space_given?
        action_name == 'create' || params.dig(:plant, :space_id).present?
      end

      # Species is a shared catalogue, not owned by the user, so a miss is a
      # bad value on the form rather than someone else's record: 422, not 404.
      private def set_species
        @species = Species.find_by(id: params.dig(:plant, :species_id))
        return if @species

        render json: { errors: { species: [I18n.t('activerecord.errors.models.plant.attributes.species.not_found')] } },
          status: :unprocessable_content
      end

      private def species_given?
        params.dig(:plant, :species_id).present?
      end

      private def set_plant
        @plant = current_user.plants.includes(:space, species: { image_attachment: :blob }).find_by(id: params[:id])
        render json: { error: 'Not found' }, status: :not_found unless @plant
      end

      # The foreign keys are expected so a move-only PATCH isn't rejected as
      # empty, then dropped: space and species are only ever assigned from the
      # looked-up records.
      private def plant_params
        params.expect(plant: [:species_id, :space_id, :nickname, :notes, :acquired_at, :last_watered_at, :last_fed_at])
              .except(:space_id, :species_id)
      end
    end
  end
end
