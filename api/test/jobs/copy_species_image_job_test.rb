# frozen_string_literal: true

require 'test_helper'

class CopySpeciesImageJobTest < ActiveJob::TestCase
  test 'does nothing for a species that no longer exists' do
    assert_nothing_raised { CopySpeciesImageJob.perform_now(0) }
  end

  test 'a transient download failure is retried later' do
    species = species(:monstera)
    species.update_column(:image_url, 'https://perenual.com/storage/monstera.jpg') # rubocop:disable Rails/SkipsModelValidations -- seed a copyable URL without enqueuing
    # Minitest 6 has no Object#stub; swap the method and put it back.
    original_download = RemoteImageClient.instance_method(:download)
    RemoteImageClient.define_method(:download) { |_url| raise RemoteImageClient::TransientError, 'rate limited' }

    assert_enqueued_with(job: CopySpeciesImageJob, args: [species.id]) do
      CopySpeciesImageJob.perform_now(species.id)
    end
  ensure
    RemoteImageClient.define_method(:download, original_download)
  end
end
