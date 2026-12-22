# frozen_string_literal: true

module Api
  module V1
    class ProfilesController < BaseController
      before_action :require_current_password, only: :destroy

      def show
        render json: current_user.as_json(stats: true)
      end

      def update
        if current_user.update(profile_params)
          render json: current_user.as_json(stats: true)
        else
          render json: { errors: current_user.errors.messages }, status: :unprocessable_content
        end
      end

      # Deleting the account is the one irreversible action here, so a
      # leaked access token alone must not be enough to trigger it.
      def destroy
        current_user.destroy!
        head :no_content
      end

      private def profile_params
        params.expect(
          user: [:name, :email, :timezone, :onboarding_intent, :onboarding_step_reached,
                 :latitude, :longitude, :location_label,
                 :notify_care_reminders, :notify_achievements,
                 :home_view, { pinned_entry_kinds: [] }]
        )
      end
    end
  end
end
