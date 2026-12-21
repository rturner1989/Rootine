# frozen_string_literal: true

class AddOpenToRainToSpaces < ActiveRecord::Migration[8.1]
  def up
    add_column :spaces, :open_to_rain, :boolean, default: true, null: false
    execute "UPDATE spaces SET open_to_rain = FALSE WHERE icon = 'greenhouse'"
  end

  def down
    remove_column :spaces, :open_to_rain
  end
end
