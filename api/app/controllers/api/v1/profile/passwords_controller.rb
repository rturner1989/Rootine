# frozen_string_literal: true

module Api
  module V1
    module Profile
      class PasswordsController < Api::V1::BaseController
        before_action :require_current_password

        def update
          if current_user.update(password_params)
            current_user.revoke_sessions!(except: current_refresh_token)
            render json: { message: 'Password updated — your other devices have been signed out.' }
          else
            render json: { errors: current_user.errors.messages }, status: :unprocessable_content
          end
        end

        private def password_params
          params.expect(user: [:password, :password_confirmation])
        end
      end
    end
  end
end
