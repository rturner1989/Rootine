# frozen_string_literal: true

module Api
  module V1
    class JournalEntriesController < BaseController
      before_action :set_entry, only: [:update, :destroy]
      before_action :set_plant, only: [:create], if: :plant_given?

      def create
        entry = current_user.journal_entries.new(entry_params)
        entry.plant = @plant

        if entry.save
          render json: entry, status: :created
        else
          render json: { errors: entry.errors.messages }, status: :unprocessable_content
        end
      end

      def update
        if @entry.update(entry_params.except(:kind))
          render json: @entry
        else
          render json: { errors: @entry.errors.messages }, status: :unprocessable_content
        end
      end

      def destroy
        @entry.destroy!
        head :no_content
      end

      private def set_entry
        @entry = current_user.journal_entries.find_by(id: params[:id])
        render json: { error: 'Not found' }, status: :not_found unless @entry
      end

      private def set_plant
        @plant = current_user.plants.find_by(id: params.dig(:journal_entry, :plant_id))
        render json: { error: 'Not found' }, status: :not_found unless @plant
      end

      private def plant_given?
        params.dig(:journal_entry, :plant_id).present?
      end

      # The plant is expected so a request carrying only it isn't rejected as
      # empty, then dropped: it is only ever assigned from the looked-up record.
      private def entry_params
        params.expect(journal_entry: [:plant_id, :kind, :body, :height_cm, :new_leaves, :image]).except(:plant_id)
      end
    end
  end
end
