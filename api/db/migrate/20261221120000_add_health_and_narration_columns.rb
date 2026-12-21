# frozen_string_literal: true

class AddHealthAndNarrationColumns < ActiveRecord::Migration[8.1]
  def change
    add_column :plants, :recovering_since, :datetime
    add_column :care_logs, :narration, :string
  end
end
