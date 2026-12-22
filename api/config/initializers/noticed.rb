# frozen_string_literal: true

# Noticed queues its delivery as soon as a notifier is called. Inside a
# transaction a worker could then look for the event before it has committed.
Rails.application.config.to_prepare do
  Noticed::EventJob.enqueue_after_transaction_commit = true
end
