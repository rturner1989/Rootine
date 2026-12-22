# frozen_string_literal: true

class AddViewPreferencesToUsers < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :home_view, :string, default: 'house', null: false
    add_column :users, :pinned_entry_kinds, :string, array: true, default: [], null: false
  end
end
