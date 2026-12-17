# frozen_string_literal: true

require 'test_helper'

class SpeciesImageTest < ActiveSupport::TestCase
  include ActiveJob::TestHelper

  REMOTE_URL = 'https://perenual.com/storage/species_image/1/regular/monstera.jpg'

  setup do
    @species = species(:monstera)
    @species.update_column(:image_url, REMOTE_URL) # rubocop:disable Rails/SkipsModelValidations -- seed the remote URL without enqueuing a copy
    Rails.cache.clear
  end

  def image_client(status: 200, body: file_fixture('test_plant.jpg').binread, content_type: 'image/jpeg', &raiser)
    connection = Faraday.new do |f|
      f.response :raise_error
      f.adapter :test do |stub|
        stub.get(%r{.*}) do
          raiser&.call
          [status, { 'Content-Type' => content_type }, body]
        end
      end
    end
    RemoteImageClient.new(connection: connection)
  end

  test 'as_json serves the remote URL until the image is copied' do
    assert_equal REMOTE_URL, @species.as_json[:image_url]
  end

  test 'copy_remote_image stores the image and as_json serves our proxy URL' do
    assert @species.copy_remote_image(client: image_client)

    @species.reload
    assert @species.image.attached?
    assert_equal REMOTE_URL, @species.image_source_url
    assert_match %r{\A/rails/active_storage/blobs/proxy/}, @species.as_json[:image_url]
  end

  test 'a copy from the same path is skipped even when the signature changes' do
    @species.copy_remote_image(client: image_client)
    @species.update_column(:image_url, "#{REMOTE_URL}?X-Amz-Signature=fresh") # rubocop:disable Rails/SkipsModelValidations -- simulate a re-signed link

    assert_not @species.reload.image_copy_needed?
  end

  test 'a new image path is copied again' do
    @species.copy_remote_image(client: image_client)
    @species.update_column(:image_url, REMOTE_URL.sub('monstera', 'monstera-2')) # rubocop:disable Rails/SkipsModelValidations -- simulate Perenual changing the image

    assert @species.reload.image_copy_needed?
  end

  test 'an expired link (403) leaves the remote URL in place' do
    assert_not @species.copy_remote_image(client: image_client(status: 403, body: 'Forbidden', content_type: 'text/plain'))

    assert_not @species.reload.image.attached?
    assert_equal REMOTE_URL, @species.as_json[:image_url]
  end

  test 'a timeout is raised as transient so the job can retry' do
    client = image_client { raise Faraday::TimeoutError, 'read timeout' }

    assert_raises(RemoteImageClient::TransientError) { @species.copy_remote_image(client: client) }
    assert_not @species.reload.image.attached?
  end

  test 'rate limiting is raised as transient so the job can retry' do
    assert_raises(RemoteImageClient::TransientError) do
      @species.copy_remote_image(client: image_client(status: 429, body: '', content_type: 'text/plain'))
    end
  end

  test 'a body that is not an image is rejected' do
    assert_not @species.copy_remote_image(client: image_client(body: '<html>login</html>', content_type: 'text/html'))

    assert_not @species.reload.image.attached?
  end

  test 'hosts outside the allow-list are never fetched' do
    @species.update_column(:image_url, 'https://169.254.169.254/latest/meta-data') # rubocop:disable Rails/SkipsModelValidations -- a client-supplied fallback URL

    assert_not @species.image_copy_needed?
    assert_not @species.copy_remote_image(client: image_client { flunk 'fetched a disallowed host' })
  end

  test 'plain http is never fetched' do
    @species.update_column(:image_url, REMOTE_URL.sub('https', 'http')) # rubocop:disable Rails/SkipsModelValidations -- seed an insecure URL

    assert_not @species.image_copy_needed?
  end

  test 'changing image_url queues a copy' do
    assert_enqueued_with(job: CopySpeciesImageJob, args: [@species.id]) do
      @species.update!(image_url: REMOTE_URL.sub('monstera', 'monstera-new'))
    end
  end

  test 'saving without touching image_url queues nothing' do
    assert_no_enqueued_jobs(only: CopySpeciesImageJob) do
      @species.update!(description: 'Updated')
    end
  end

  test 'a refresh keeps the record of where the copy came from' do
    @species.copy_remote_image(client: image_client)
    @species.update_columns(external_id: '1', source: Species::PERENUAL_SOURCE, details_synced_at: 1.month.ago) # rubocop:disable Rails/SkipsModelValidations -- make the row a stale Perenual species

    details_client = Struct.new(:data) do
      def details(_id) = data

      def build_species(_data) = Species.new(common_name: 'Monstera', watering_frequency_days: 7, image_url: REMOTE_URL)
    end.new({})

    @species.refresh_if_stale!(client: details_client)

    assert_equal REMOTE_URL, @species.reload.image_source_url
  end

  test 'copying a popular species busts the popular cache' do
    Species.popular_payload
    assert Rails.cache.exist?(Species::POPULAR_CACHE_KEY)

    @species.copy_remote_image(client: image_client)

    assert_not Rails.cache.exist?(Species::POPULAR_CACHE_KEY)
  end
end
