# frozen_string_literal: true

require 'test_helper'

class TokensPurgeJobTest < ActiveJob::TestCase
  setup do
    @user = users(:john)
    @long_ago = (TokensPurgeJob::RETENTION + 1.day).ago
    @recently = (TokensPurgeJob::RETENTION - 1.day).ago
  end

  test 'deletes refresh tokens expired or revoked longer ago than the retention' do
    _raw, expired = RefreshToken.generate(@user)
    expired.update!(expires_at: @long_ago)
    _raw, revoked = RefreshToken.generate(@user)
    revoked.update!(revoked_at: @long_ago)

    TokensPurgeJob.perform_now

    assert_not RefreshToken.exists?(expired.id)
    assert_not RefreshToken.exists?(revoked.id)
  end

  test 'keeps live refresh tokens and ones that stopped working inside the retention' do
    _raw, live = RefreshToken.generate(@user)
    _raw, recently_revoked = RefreshToken.generate(@user)
    recently_revoked.update!(revoked_at: @recently)
    _raw, recently_expired = RefreshToken.generate(@user)
    recently_expired.update!(expires_at: @recently)

    TokensPurgeJob.perform_now

    assert RefreshToken.exists?(live.id)
    assert RefreshToken.exists?(recently_revoked.id)
    assert RefreshToken.exists?(recently_expired.id)
  end

  test 'deletes password reset tokens expired or used longer ago than the retention' do
    _raw, expired = PasswordResetToken.generate(@user)
    expired.update!(expires_at: @long_ago)
    _raw, used = PasswordResetToken.generate(@user)
    used.update!(used_at: @long_ago)

    TokensPurgeJob.perform_now

    assert_not PasswordResetToken.exists?(expired.id)
    assert_not PasswordResetToken.exists?(used.id)
  end

  test 'keeps unused password reset tokens and ones used inside the retention' do
    _raw, unused = PasswordResetToken.generate(@user)
    _raw, recently_used = PasswordResetToken.generate(@user)
    recently_used.update!(used_at: @recently)

    TokensPurgeJob.perform_now

    assert PasswordResetToken.exists?(unused.id)
    assert PasswordResetToken.exists?(recently_used.id)
  end
end
