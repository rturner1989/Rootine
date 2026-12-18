# frozen_string_literal: true

module Api
  module V1
    module Notifications
      class ReadAllController < BaseController
        def update
          current_user.visible_notifications.unread.mark_as_read

          render json: { unread_count: current_user.unread_notifications_count }
        end
      end
    end
  end
end
