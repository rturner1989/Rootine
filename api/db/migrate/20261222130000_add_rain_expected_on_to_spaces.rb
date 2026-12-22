# frozen_string_literal: true

class AddRainExpectedOnToSpaces < ActiveRecord::Migration[8.1]
  def change
    add_column :spaces, :rain_expected_on, :date
  end
end
