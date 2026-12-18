# frozen_string_literal: true

# Deletes refresh and password-reset tokens that stopped working more than
# RETENTION ago: expired, revoked on logout, or used for a reset. Neither
# table is read for a token once it can't be used, so the rows only grow.
# The grace period leaves recent logouts and resets in place for anyone
# looking into a sign-in complaint.
class TokensPurgeJob < ApplicationJob
  RETENTION = 30.days

  queue_as :default

  def perform
    cutoff = RETENTION.ago
    RefreshToken.spent_before(cutoff).delete_all
    PasswordResetToken.spent_before(cutoff).delete_all
  end
end
