class AddImageSourceUrlToSpecies < ActiveRecord::Migration[8.1]
  def change
    add_column :species, :image_source_url, :string
  end
end
