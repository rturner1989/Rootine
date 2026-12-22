# frozen_string_literal: true

module Api
  module V1
    class ProfilesController < BaseController
      # One declaration for both: a second one would replace this, and deleting
      # the account would stop asking.
      before_action :require_current_password, only: [:update, :destroy], if: :password_needed?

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

      # The email decides who can reset the password, so changing it needs the
      # same proof as changing the password.
      private def password_needed?
        action_name == 'destroy' || email_changing?
      end

      private def email_changing?
        return false unless profile_params.key?(:email)

        User.normalize_value_for(:email, profile_params[:email]) != current_user.email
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
