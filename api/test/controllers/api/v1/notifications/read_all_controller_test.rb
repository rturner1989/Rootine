# frozen_string_literal: true

require 'test_helper'

class Api::V1::Notifications::ReadAllControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:john)
    @other_user = users(:jane)
    @plant = plants(:wilty)
  end

  test 'requires authentication' do
    patch api_v1_notifications_read_all_path, as: :json

    assert_response :unauthorized
  end

  test 'marks every unread notification read in one request, past the drawer page too' do
    (Api::V1::NotificationsController::PAGE_SIZE + 5).times { deliver_water_due(@user) }

    patch api_v1_notifications_read_all_path, headers: auth_headers(@user), as: :json

    assert_response :ok
    assert_equal({ 'unread_count' => 0 }, response.parsed_body)
    assert_equal 0, @user.notifications.unread.count
  end

  test 'leaves a muted family unread, so unmuting brings it back as it was' do
    deliver_water_due(@user)
    @user.update!(notify_care_reminders: false)

    patch api_v1_notifications_read_all_path, headers: auth_headers(@user), as: :json

    assert_equal 1, @user.notifications.unread.count
  end

  test 'does not touch another user’s notifications' do
    deliver_water_due(@other_user)

    patch api_v1_notifications_read_all_path, headers: auth_headers(@user), as: :json

    assert_equal 1, @other_user.notifications.unread.count
  end

  private def deliver_water_due(user)
    CareDue::WaterNotifier.with(
      record: @plant,
      plant_id: @plant.id,
      plant_nickname: @plant.nickname,
      days_overdue: 3
    ).deliver(user)
  end
end
