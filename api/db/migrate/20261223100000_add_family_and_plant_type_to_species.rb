# frozen_string_literal: true

class AddFamilyAndPlantTypeToSpecies < ActiveRecord::Migration[8.1]
  def change
    change_table :species, bulk: true do |t|
      t.string :family
      t.string :plant_type
    end
  end
end
