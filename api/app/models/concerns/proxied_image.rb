# frozen_string_literal: true

# An attached `image` and the addresses it is served from.
#
# Proxy, not redirect: the blob streams through Rails at a stable path. The
# redirect controller's 302 points at a host-dependent disk URL, which breaks
# behind a dev or production reverse proxy (it would name the internal API host
# the browser can't reach).
module ProxiedImage
  extend ActiveSupport::Concern

  THUMBNAIL_PIXELS = 160

  included do
    has_one_attached :image do |attachable|
      attachable.variant :thumbnail, resize_to_fill: [THUMBNAIL_PIXELS, THUMBNAIL_PIXELS]
    end
  end

  def image_proxy_path
    return nil unless image.attached?

    proxy_path(image)
  end

  # Rows saved before uploads were checked can hold a type that can't be
  # resized; asking for its thumbnail would raise.
  def thumbnail_proxy_path
    return image_proxy_path unless image.attached? && image.variable?

    proxy_path(image.variant(:thumbnail))
  end

  private def proxy_path(file)
    Rails.application.routes.url_helpers.rails_storage_proxy_url(file, only_path: true)
  end
end
