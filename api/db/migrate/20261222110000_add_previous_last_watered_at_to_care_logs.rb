# frozen_string_literal: true

class AddPreviousLastWateredAtToCareLogs < ActiveRecord::Migration[8.1]
  def change
    add_column :care_logs, :previous_last_watered_at, :datetime
  end
end
