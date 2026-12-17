# frozen_string_literal: true

module Authenticatable
  extend ActiveSupport::Concern

  private def authenticate!
    render json: { error: 'Unauthorized' }, status: :unauthorized unless current_user
  end

  private def current_user
    return @current_user if defined?(@current_user)

    token = request.headers['Authorization']&.split&.last
    if token.present?
      payload = JwtToken.decode(token)
      @current_user = User.find_by(id: payload[:user_id]) if payload
    end
  end

  # Re-authentication for account-level changes. A wrong password is a 422
  # on current_password so the client lands it on that field.
  private def require_current_password
    return if current_user.authenticate(params[:current_password])

    render json: { errors: { current_password: [I18n.t('activerecord.errors.models.user.attributes.current_password.incorrect')] } },
      status: :unprocessable_content
  end

  private def current_refresh_token
    RefreshToken.find_by_raw_token(cookies[:refresh_token])
  end

  private def set_refresh_token_cookie(raw_token)
    cookies[:refresh_token] = {
      value: raw_token,
      httponly: true,
      secure: Rails.application.config.force_ssl,
      same_site: :lax,
      expires: RefreshToken::TTL.from_now,
      path: '/api/v1'
    }
  end

  private def clear_refresh_token_cookie
    cookies.delete(:refresh_token, path: '/api/v1')
  end
end
