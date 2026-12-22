# frozen_string_literal: true

require 'test_helper'

class Api::V1::PasswordResetsControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:john)
    ActionMailer::Base.deliveries.clear
  end

  test 'create accepts a known email, creates a token, enqueues the mailer' do
    assert_enqueued_emails 1 do
      assert_difference -> { @user.password_reset_tokens.count }, 1 do
        post api_v1_password_resets_path,
          params: { password_reset: { email: @user.email } },
          as: :json
      end
    end
    assert_response :accepted
  end

  test 'create with an unknown email returns the same response and sends no mail' do
    assert_no_enqueued_emails do
      assert_no_difference -> { PasswordResetToken.count } do
        post api_v1_password_resets_path,
          params: { password_reset: { email: 'nobody@example.com' } },
          as: :json
      end
    end
    assert_response :accepted
    json = response.parsed_body
    assert_match(/if an account exists/i, json['message'])
  end

  test 'create matches emails case-insensitively' do
    assert_enqueued_emails 1 do
      post api_v1_password_resets_path,
        params: { password_reset: { email: @user.email.upcase } },
        as: :json
    end
  end

  test 'create ignores a list of emails' do
    assert_no_enqueued_emails do
      post api_v1_password_resets_path,
        params: { password_reset: { email: [@user.email, 'nobody@example.com'] } },
        as: :json
    end
    assert_response :accepted
  end

  test 'create does not require authentication' do
    post api_v1_password_resets_path,
      params: { password_reset: { email: @user.email } },
      as: :json
    assert_response :accepted
  end

  test 'update with a valid token resets the password and consumes the token' do
    raw, record = PasswordResetToken.generate(@user)

    patch api_v1_password_reset_path(raw),
      params: { password_reset: { password: 'fresh-pass-88', password_confirmation: 'fresh-pass-88' } },
      as: :json

    assert_response :ok
    assert @user.reload.authenticate('fresh-pass-88')
    assert_not_nil record.reload.used_at
  end

  test 'update is idempotent rejection — reusing a token returns 410' do
    raw, record = PasswordResetToken.generate(@user)
    record.update!(used_at: Time.current)

    patch api_v1_password_reset_path(raw),
      params: { password_reset: { password: 'fresh-pass-88', password_confirmation: 'fresh-pass-88' } },
      as: :json

    assert_response :gone
  end

  test 'update with an expired token returns 410' do
    raw, _record = PasswordResetToken.generate(@user, expires_in: 1.second)

    travel 2.seconds do
      patch api_v1_password_reset_path(raw),
        params: { password_reset: { password: 'fresh-pass-88', password_confirmation: 'fresh-pass-88' } },
        as: :json
    end

    assert_response :gone
  end

  test 'update with an unknown token returns 410' do
    patch api_v1_password_reset_path('not-a-real-token'),
      params: { password_reset: { password: 'fresh-pass-88', password_confirmation: 'fresh-pass-88' } },
      as: :json

    assert_response :gone
  end

  test 'update with mismatched confirmation returns 422 and leaves the token unused' do
    raw, record = PasswordResetToken.generate(@user)

    patch api_v1_password_reset_path(raw),
      params: { password_reset: { password: 'fresh-pass-88', password_confirmation: 'typo-88' } },
      as: :json

    assert_response :unprocessable_entity
    assert_nil record.reload.used_at
  end

  test 'update with a too-short password returns 422 and leaves the token unused' do
    raw, record = PasswordResetToken.generate(@user)

    patch api_v1_password_reset_path(raw),
      params: { password_reset: { password: 'short1', password_confirmation: 'short1' } },
      as: :json

    assert_response :unprocessable_entity
    assert_nil record.reload.used_at
  end

  test 'update revokes every refresh token the user has' do
    _raw_a, session_a = RefreshToken.generate(@user)
    _raw_b, session_b = RefreshToken.generate(@user)
    raw, _record = PasswordResetToken.generate(@user)

    patch api_v1_password_reset_path(raw),
      params: { password_reset: { password: 'fresh-pass-88', password_confirmation: 'fresh-pass-88' } },
      as: :json

    assert_response :ok
    assert_not session_a.reload.usable?
    assert_not session_b.reload.usable?
  end

  test 'update consumes every other active reset link the user has' do
    older_raw, _older = PasswordResetToken.generate(@user)
    newer_raw, _newer = PasswordResetToken.generate(@user)

    patch api_v1_password_reset_path(newer_raw),
      params: { password_reset: { password: 'fresh-pass-88', password_confirmation: 'fresh-pass-88' } },
      as: :json
    patch api_v1_password_reset_path(older_raw),
      params: { password_reset: { password: 'other-pass-99', password_confirmation: 'other-pass-99' } },
      as: :json

    assert_response :gone
    assert @user.reload.authenticate('fresh-pass-88')
  end

  test 'requesting a new link leaves an earlier one usable' do
    earlier_raw, _earlier = PasswordResetToken.generate(@user)
    post api_v1_password_resets_path, params: { password_reset: { email: @user.email } }, as: :json

    patch api_v1_password_reset_path(earlier_raw),
      params: { password_reset: { password: 'fresh-pass-88', password_confirmation: 'fresh-pass-88' } },
      as: :json

    assert_response :ok
  end

  test 'a rejected update revokes no sessions and consumes no other links' do
    _session_raw, session = RefreshToken.generate(@user)
    raw, _record = PasswordResetToken.generate(@user)
    _other_raw, other_link = PasswordResetToken.generate(@user)

    patch api_v1_password_reset_path(raw),
      params: { password_reset: { password: 'fresh-pass-88', password_confirmation: 'typo-88' } },
      as: :json

    assert_response :unprocessable_entity
    assert session.reload.usable?
    assert other_link.reload.usable?
  end

  test 'create throttles to 10 POSTs per hour per IP and responds 429 with a JSON body' do
    with_throttling do
      10.times do
        post api_v1_password_resets_path,
          params: { password_reset: { email: "nobody+#{SecureRandom.hex(4)}@example.com" } },
          as: :json
        assert_response :accepted
      end

      post api_v1_password_resets_path,
        params: { password_reset: { email: "nobody+#{SecureRandom.hex(4)}@example.com" } },
        as: :json

      assert_response :too_many_requests
      assert_equal 'Too many requests, please try again later.', response.parsed_body['error']
    end
  end

  test 'a link sent before the email changed no longer works' do
    raw_token, = PasswordResetToken.generate(@user)
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { current_password: 'greenthumb99', user: { email: 'new@doe.com' } }, as: :json
    assert_response :ok

    patch api_v1_password_reset_path(raw_token),
      params: { password_reset: { password: 'newpassword1', password_confirmation: 'newpassword1' } }, as: :json

    assert_response :gone
    assert @user.reload.authenticate('greenthumb99')
  end

  test 'a link sent before the password was changed no longer works' do
    raw_token, = PasswordResetToken.generate(@user)
    patch api_v1_profile_password_path, headers: auth_headers(@user),
      params: { current_password: 'greenthumb99', user: { password: 'ownerchoice1', password_confirmation: 'ownerchoice1' } }, as: :json
    assert_response :ok

    patch api_v1_password_reset_path(raw_token),
      params: { password_reset: { password: 'newpassword1', password_confirmation: 'newpassword1' } }, as: :json

    assert_response :gone
    assert @user.reload.authenticate('ownerchoice1')
  end

  test 'a link still works after any other profile change' do
    raw_token, = PasswordResetToken.generate(@user)
    patch api_v1_profile_path, headers: auth_headers(@user), params: { user: { name: 'New Name', email: ' JOHN@doe.com ' } }, as: :json
    assert_response :ok

    patch api_v1_password_reset_path(raw_token),
      params: { password_reset: { password: 'newpassword1', password_confirmation: 'newpassword1' } }, as: :json

    assert_response :ok
    assert @user.reload.authenticate('newpassword1')
  end

  test 'create throttles to 3 POSTs per hour per email regardless of source IP' do
    with_throttling do
      email = 'repeat@example.com'
      3.times do |i|
        post api_v1_password_resets_path,
          params: { password_reset: { email: email } },
          headers: { 'REMOTE_ADDR' => "10.0.0.#{i + 1}" },
          as: :json
        assert_response :accepted
      end

      post api_v1_password_resets_path,
        params: { password_reset: { email: email } },
        headers: { 'REMOTE_ADDR' => '10.0.0.99' },
        as: :json

      assert_response :too_many_requests
    end
  end
end
