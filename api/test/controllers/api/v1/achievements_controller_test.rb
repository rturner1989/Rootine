# frozen_string_literal: true

require 'test_helper'

class Api::V1::AchievementsControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:john)
    Achievement.where(user: @user).destroy_all
  end

  test 'index lists every milestone the person has earned, newest first' do
    earned_at = 2.days.ago
    oldest = Achievement.create!(user: @user, kind: 'first_plant', earned_at: 1.year.ago)
    first_of_pair = Achievement.create!(user: @user, kind: 'login_streak_7', earned_at: earned_at, seen_at: 1.day.ago)
    second_of_pair = Achievement.create!(user: @user, kind: 'login_streak_30', earned_at: earned_at)

    get api_v1_achievements_path, headers: auth_headers(@user), as: :json

    assert_response :ok
    achievements = response.parsed_body['achievements']
    assert_equal [second_of_pair, first_of_pair, oldest].map(&:id), achievements.pluck('id')
    assert_equal %w[earned_at emoji id kind label metadata plant_id seen_at], achievements.first.keys.sort
  end

  test 'index never lists another persons milestones, and is empty with none' do
    Achievement.create!(user: users(:jane), kind: 'first_plant', earned_at: 1.day.ago)

    get api_v1_achievements_path, headers: auth_headers(@user), as: :json

    assert_response :ok
    assert_equal({ 'achievements' => [] }, response.parsed_body)
  end

  test 'index requires authentication' do
    get api_v1_achievements_path, as: :json

    assert_response :unauthorized
  end

  test 'index sends the plant a milestone was earned for, and null for the rest' do
    plant = @user.plants.first
    anniversary = Achievement.create!(user: @user, kind: 'plant_anniversary', source: plant, milestone: 30,
                                      earned_at: 1.hour.ago, metadata: { plant_nickname: plant.nickname, day_count: 30 })
    streak = Achievement.create!(user: @user, kind: 'care_streak_7', earned_at: 2.hours.ago)

    get api_v1_achievements_path, headers: auth_headers(@user), as: :json

    by_id = response.parsed_body['achievements'].index_by { |achievement| achievement['id'] }
    assert_equal plant.id, by_id[anniversary.id]['plant_id']
    assert_nil by_id[streak.id]['plant_id']
  end

  test 'update marks the achievement as seen' do
    achievement = Achievement.create!(user: @user, kind: 'login_streak_7', earned_at: 1.minute.ago)

    patch api_v1_achievement_path(achievement), headers: auth_headers(@user), as: :json

    assert_response :ok
    assert_not_nil achievement.reload.seen_at
    assert response.parsed_body['achievement'].key?('plant_id')
  end

  test 'update is idempotent — re-marking a seen achievement leaves seen_at unchanged' do
    timestamp = 1.day.ago
    achievement = Achievement.create!(user: @user, kind: 'login_streak_7', earned_at: 2.days.ago, seen_at: timestamp)

    patch api_v1_achievement_path(achievement), headers: auth_headers(@user), as: :json

    assert_response :ok
    assert_in_delta timestamp.to_f, achievement.reload.seen_at.to_f, 0.001
  end

  test 'update scopes to current_user — cannot mark another users achievement' do
    other = User.create!(email: 'other-seen@test.com', name: 'Other', password: 'greenthumb99')
    achievement = Achievement.create!(user: other, kind: 'login_streak_7', earned_at: 1.minute.ago)

    patch api_v1_achievement_path(achievement), headers: auth_headers(@user), as: :json
    assert_response :not_found
    assert_equal({ 'error' => 'Not found' }, response.parsed_body)
  end
end
