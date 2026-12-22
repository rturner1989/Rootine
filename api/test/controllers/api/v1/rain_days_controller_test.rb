# frozen_string_literal: true

require 'test_helper'

class Api::V1::RainDaysControllerTest < ActionDispatch::IntegrationTest
  setup do
    travel_to Time.current.change(hour: 17)
    @rosa = users(:rosa)
    @olive = plants(:olive)
    # rubocop:disable-next Rails/SkipsModelValidations -- pins the anchor to the travelled-to clock
    @olive.update_columns(last_watered_at: 5.days.ago)
    @rain_day = RainDay.record(user: @rosa, fell_on: Date.yesterday, rainfall_mm: 6.8, occurred_at: 1.day.ago.noon)
  end

  test 'destroy requires authentication' do
    delete api_v1_rain_day_path(@rain_day), as: :json

    assert_response :unauthorized
  end

  test 'destroy undoes the day and answers 204' do
    delete api_v1_rain_day_path(@rain_day), headers: auth_headers(@rosa), as: :json

    assert_response :no_content
    assert_equal 5.days.ago, @olive.reload.last_watered_at
    assert @rain_day.reload.dismissed_at
  end

  test 'undoing twice is a 404' do
    2.times { delete api_v1_rain_day_path(@rain_day), headers: auth_headers(@rosa), as: :json }

    assert_response :not_found
  end

  test 'another person\'s day is a 404 and stays' do
    delete api_v1_rain_day_path(@rain_day), headers: auth_headers(users(:john)), as: :json

    assert_response :not_found
    assert_nil @rain_day.reload.dismissed_at
    assert_equal 1.day.ago.noon, @olive.reload.last_watered_at
  end
end
