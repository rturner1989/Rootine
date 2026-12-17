# frozen_string_literal: true

module Api
  module V1
    module Spaces
      class ArchivesController < BaseController
        before_action :set_space

        def create
          if @space.archive
            render json: @space
          else
            render json: { errors: @space.errors.messages }, status: :unprocessable_content
          end
        end

        def destroy
          if @space.unarchive
            render json: @space
          else
            render json: { errors: @space.errors.messages }, status: :unprocessable_content
          end
        end

        private def set_space
          @space = current_user.spaces.find_by(id: params[:space_id])
          render json: { error: 'Not found' }, status: :not_found unless @space
        end
      end
    end
  end
end
