# frozen_string_literal: true

class AddRainCheckedOnToUsers < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :rain_checked_on, :date
  end
end
