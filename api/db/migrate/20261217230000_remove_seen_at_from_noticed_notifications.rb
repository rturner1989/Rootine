# frozen_string_literal: true

class RemoveSeenAtFromNoticedNotifications < ActiveRecord::Migration[8.1]
  def change
    remove_column :noticed_notifications, :seen_at, :datetime, precision: nil
  end
end
