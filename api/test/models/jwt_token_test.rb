# frozen_string_literal: true

require 'test_helper'

class JwtTokenTest < ActiveSupport::TestCase
  setup do
    @user = users(:john)
  end

  test 'encode and decode returns user_id' do
    token = JwtToken.encode({ user_id: @user.id })
    payload = JwtToken.decode(token)
    assert_equal @user.id, payload[:user_id]
  end

  test 'expired token returns nil' do
    token = JwtToken.encode({ user_id: @user.id }, expires_in: -1.minute)
    payload = JwtToken.decode(token)
    assert_nil payload
  end

  test 'invalid token returns nil' do
    payload = JwtToken.decode('garbage.token.here')
    assert_nil payload
  end

  test 'a correctly signed token with a non-numeric nbf returns nil' do
    assert_nil JwtToken.decode(signed_token(user_id: @user.id, exp: 5.minutes.from_now.to_i, nbf: 'tomorrow'))
  end

  test 'a correctly signed token with a future nbf returns nil' do
    assert_nil JwtToken.decode(signed_token(user_id: @user.id, exp: 5.minutes.from_now.to_i, nbf: 1.minute.from_now.to_i))
  end

  test 'a correctly signed token with no exp returns nil' do
    assert_nil JwtToken.decode(signed_token(user_id: @user.id))
  end

  test 'a correctly signed token whose payload is not an object returns nil' do
    [[1, 2], 'abc', 7, nil].each do |payload|
      assert_nil JwtToken.decode(signed_token(payload)), "expected nil for #{payload.inspect}"
    end
  end

  # JWT.encode refuses a malformed claim, so the token is assembled by hand, as a forger holding the secret would.
  private def signed_token(payload)
    segments = [{ alg: 'HS256' }, payload].map { |part| Base64.urlsafe_encode64(part.to_json, padding: false) }
    signature = OpenSSL::HMAC.digest('SHA256', JwtToken::SECRET, segments.join('.'))

    [*segments, Base64.urlsafe_encode64(signature, padding: false)].join('.')
  end
end
