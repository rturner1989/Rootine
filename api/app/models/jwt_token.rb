# frozen_string_literal: true

class JwtToken
  SECRET = ENV.fetch('JWT_SECRET')

  def self.encode(payload, expires_in: 15.minutes)
    payload = payload.dup
    payload[:exp] = expires_in.from_now.to_i

    JWT.encode(payload, SECRET, 'HS256')
  end

  def self.user_id_from(authorization)
    token = authorization&.split&.last
    return if token.blank?

    decode(token)&.dig(:user_id)
  end

  def self.decode(token)
    payload, = JWT.decode(token, SECRET, true, algorithm: 'HS256', required_claims: ['exp'])
    return unless payload.is_a?(Hash)

    payload.symbolize_keys
  rescue JWT::DecodeError
    nil
  end
end
