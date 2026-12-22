# frozen_string_literal: true

class CreateJournalEntries < ActiveRecord::Migration[8.1]
  def change
    create_table :journal_entries do |t|
      t.references :user, null: false, foreign_key: true, index: false
      t.references :plant, foreign_key: true, index: false
      t.string :kind, null: false
      t.text :body
      t.decimal :height_cm, precision: 5, scale: 1
      t.integer :new_leaves
      t.timestamps

      t.index [:user_id, :created_at]
      t.index [:plant_id, :created_at]
    end

    add_reference :plant_photos, :journal_entry, foreign_key: true, index: { unique: true }
  end
end
