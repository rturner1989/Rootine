# frozen_string_literal: true

# == Schema Information
#
# Table name: rain_days
#
#  id           :bigint           not null, primary key
#  dismissed_at :datetime
#  fell_on      :date             not null
#  occurred_at  :datetime         not null
#  rainfall_mm  :decimal(5, 1)    not null
#  created_at   :datetime         not null
#  updated_at   :datetime         not null
#  user_id      :bigint           not null
#
# Indexes
#
#  index_rain_days_on_user_id_and_fell_on      (user_id,fell_on) UNIQUE
#  index_rain_days_on_user_id_and_occurred_at  (user_id,occurred_at)
#
# Foreign Keys
#
#  fk_rails_...  (user_id => users.id)
#
class RainDay < ApplicationRecord
  belongs_to :user
  has_many :care_logs, dependent: :destroy

  validates :fell_on, presence: true, uniqueness: { scope: :user_id }
  validates :rainfall_mm, numericality: { greater_than: 0 }
  validates :occurred_at, presence: true
end
