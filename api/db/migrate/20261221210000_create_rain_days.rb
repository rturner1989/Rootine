# frozen_string_literal: true

class CreateRainDays < ActiveRecord::Migration[8.1]
  def change
    create_table :rain_days do |t|
      t.references :user, null: false, foreign_key: true, index: false
      t.date :fell_on, null: false
      t.decimal :rainfall_mm, precision: 5, scale: 1, null: false
      t.datetime :occurred_at, null: false
      t.datetime :dismissed_at
      t.timestamps

      t.index [:user_id, :fell_on], unique: true
      t.index [:user_id, :occurred_at]
    end

    add_reference :care_logs, :rain_day, foreign_key: true, index: false
    add_index :care_logs, [:rain_day_id, :plant_id], unique: true, where: 'rain_day_id IS NOT NULL'
  end
end
