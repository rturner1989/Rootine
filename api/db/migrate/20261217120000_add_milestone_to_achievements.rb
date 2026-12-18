# frozen_string_literal: true

class AddMilestoneToAchievements < ActiveRecord::Migration[8.1]
  # A plant earns plant_anniversary more than once (30 days, 100 days, each
  # year), so the unique key needs the milestone. Global kinds leave it NULL,
  # and NULLS NOT DISTINCT keeps them earn-once.
  def up
    add_column :achievements, :milestone, :integer

    execute(<<~SQL.squish)
      UPDATE achievements
      SET milestone = (metadata->>'day_count')::integer
      WHERE kind = 'plant_anniversary' AND metadata ? 'day_count'
    SQL

    remove_index :achievements, name: :index_achievements_on_user_kind_source
    add_index :achievements, [:user_id, :kind, :source_type, :source_id, :milestone],
              unique: true, nulls_not_distinct: true,
              name: :index_achievements_on_user_kind_source_milestone
  end

  def down
    remove_index :achievements, name: :index_achievements_on_user_kind_source_milestone
    execute(<<~SQL.squish)
      DELETE FROM achievements a USING achievements b
      WHERE a.id > b.id
        AND a.user_id = b.user_id
        AND a.kind = b.kind
        AND a.source_type IS NOT DISTINCT FROM b.source_type
        AND a.source_id IS NOT DISTINCT FROM b.source_id
    SQL
    add_index :achievements, [:user_id, :kind, :source_type, :source_id],
              unique: true, nulls_not_distinct: true,
              name: :index_achievements_on_user_kind_source
    remove_column :achievements, :milestone
  end
end
