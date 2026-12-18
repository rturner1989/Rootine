# frozen_string_literal: true

class CopySpeciesImageJob < ApplicationJob
  queue_as :default

  # Giving up is safe: the species keeps serving its remote URL, and the
  # next refresh or backfill queues another copy.
  retry_on RemoteImageClient::TransientError, wait: :polynomially_longer, attempts: 5 do |_job, error|
    Rails.logger.warn("Species image copy gave up: #{error.message}")
  end

  def perform(species_id)
    Species.find_by(id: species_id)&.copy_remote_image
  end
end
