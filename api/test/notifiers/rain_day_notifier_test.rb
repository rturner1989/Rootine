# frozen_string_literal: true

require 'test_helper'

class RainDayNotifierTest < ActiveSupport::TestCase
  include ActionCable::TestHelper
  include ActiveJob::TestHelper

  setup do
    travel_to Time.utc(2026, 12, 11, 5)
    @rosa = users(:rosa)
    @olive = plants(:olive)
    @basil = plants(:basil)
    # rubocop:disable-next Rails/SkipsModelValidations -- fixture times follow the real clock, this test's is pinned
    Plant.where(id: [@olive, @basil]).update_all(created_at: 60.days.ago, last_watered_at: 5.days.ago)
  end

  test 'names the plants, the date and the rainfall, with the params the client reads' do
    rain_day = record_rain

    envelope = note.as_json
    assert_equal 'rain_day', envelope[:kind]
    assert_equal 'Rain watered 2 plants', envelope[:title]
    assert_equal 'Thu 10 Dec · 6.8 mm', envelope[:meta]
    assert_equal(
      { 'rain_day_id' => rain_day.id, 'fell_on' => '2026-12-10', 'plant_count' => 2, 'rainfall_mm' => 6.8 },
      JSON.parse(envelope.to_json)['params']
    )
  end

  test 'one plant is singular and a whole number of millimetres has no decimals' do
    @basil.destroy!
    record_rain(rainfall_mm: 7)

    assert_equal ['Rain watered 1 plant', 'Thu 10 Dec · 7 mm'], [note.title, note.meta]
  end

  test 'opens the plant when rain watered one, and the Journal once that plant is deleted' do
    @basil.destroy!
    record_rain
    assert_equal "/plants/#{@olive.id}", note.url

    @olive.destroy!
    assert_equal '/journal', note.url
  end

  test 'opens the Journal for several plants, also when only one of them is left' do
    record_rain
    assert_equal '/journal', note.url

    @basil.destroy!
    assert_equal '/journal', note.url
  end

  test 'is pushed to the person\'s open tabs' do
    assert_broadcasts(NotificationsChannel.broadcasting_for(@rosa), 1) do
      perform_enqueued_jobs { record_rain }
    end
  end

  test 'is not created with care reminders off' do
    @rosa.update!(notify_care_reminders: false)

    assert_no_difference(-> { Noticed::Event.count }) { assert record_rain }
  end

  test 'is hidden and uncounted while care reminders are off, and back when they are on' do
    record_rain
    assert_equal 1, @rosa.unread_notifications_count

    @rosa.update!(notify_care_reminders: false)
    assert_equal 0, @rosa.unread_notifications_count
    assert_empty @rosa.visible_notifications
    assert_empty @rosa.notification_counts[:kind_counts]

    @rosa.update!(notify_care_reminders: true)
    assert_equal({ 'rain_day' => { total: 1, unread: 1 } }, @rosa.notification_counts[:kind_counts])
  end

  private def record_rain(rainfall_mm: 6.8)
    RainDay.record(user: @rosa, fell_on: Date.new(2026, 12, 10), rainfall_mm: rainfall_mm, occurred_at: Time.utc(2026, 12, 10, 12))
  end

  private def note
    @rosa.notifications.find_by!(type: 'RainDayNotifier::Notification')
  end
end
