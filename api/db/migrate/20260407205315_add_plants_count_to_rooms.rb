# frozen_string_literal: true

class AddPlantsCountToRooms < ActiveRecord::Migration[8.1]
  # SQL rather than the Room model: Room was renamed to Space later, so a
  # model reference here stops `db:migrate` from a fresh database.
  def change
    add_column :rooms, :plants_count, :integer, default: 0, null: false

    up_only do
      execute <<~SQL.squish
        UPDATE rooms SET plants_count = (SELECT COUNT(*) FROM plants WHERE plants.room_id = rooms.id)
      SQL
    end
  end
end
