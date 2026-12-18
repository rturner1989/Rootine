# frozen_string_literal: true

# Our copy of a species' remote image_url. Perenual hands out storage links
# that expire (backlog #104), so once the image is copied the catalogue
# serves it from our storage instead.
module Species::RemoteImage
  extend ActiveSupport::Concern

  IMAGE_MAX_BYTES = 10.megabytes
  # Where image_url can point: Perenual's storage, and Wikimedia for the seed
  # rows. A fallback row takes image_url from the client's search summary, so
  # without this list the server would fetch any URL a user sends it.
  IMAGE_HOSTS = %w[perenual.com wasabisys.com upload.wikimedia.org].freeze

  included do
    has_one_attached :image

    validates :image, attached_image: { max_bytes: IMAGE_MAX_BYTES }

    after_commit :enqueue_image_copy, on: [:create, :update], if: -> { saved_change_to_image_url? && image_url.present? }
  end

  # Returns the stored image, or nil when nothing was copied. A refused
  # download (an expired link's 403) or a non-image body leaves the species
  # serving the remote URL; transient failures raise
  # RemoteImageClient::TransientError for the job to retry.
  def copy_remote_image(client: RemoteImageClient.new)
    return unless image_copy_needed?

    download = client.download(image_url)
    return unless download

    self.image = { io: StringIO.new(download[:body]), filename: image_filename, content_type: download[:content_type] }
    self.image_source_url = image_url

    unless save
      Rails.logger.warn("Species #{id} image copy rejected: #{errors.full_messages.join(', ')}")
      return
    end

    Rails.cache.delete(Species::POPULAR_CACHE_KEY) if popular?
    image
  end

  # Signed storage links change their query string on every fetch while the
  # file stays the same, so only scheme, host and path identify the image.
  def image_copy_needed?
    return false unless copyable_image_url?

    !image.attached? || image_source_url.to_s.split('?').first != image_url.split('?').first
  end

  # Proxy, not redirect — same reason as PlantPhoto#image_url.
  def display_image_url
    return image_url unless image.attached?

    Rails.application.routes.url_helpers.rails_storage_proxy_url(image, only_path: true)
  end

  private def enqueue_image_copy
    CopySpeciesImageJob.perform_later(id) if image_copy_needed?
  end

  private def copyable_image_url?
    uri = URI.parse(image_url.to_s)
    host = uri.host.to_s
    uri.is_a?(URI::HTTPS) && IMAGE_HOSTS.any? { |allowed| host == allowed || host.end_with?(".#{allowed}") }
  rescue URI::InvalidURIError
    false
  end

  private def image_filename
    File.basename(URI.parse(image_url).path).presence || "species-#{id}"
  end
end
