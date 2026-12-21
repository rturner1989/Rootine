# frozen_string_literal: true

require 'test_helper'

# rubocop:disable-next Rails/SkipsModelValidations -- update_columns seeds calculated schedule values directly so tests don't have to round-trip through Plant#calculate_schedule
class Api::V1::Journal::CalendarControllerTest < ActionDispatch::IntegrationTest
  include ActionDispatch::TestProcess::FixtureFile

  # Noon keeps every "N days ago" anchor and Date.current on the same
  # calendar day for the whole test, however close the run is to midnight.
  setup do
    travel_to Time.current.noon
    @john = users(:john)
    @jane = users(:jane)
    @sir = plants(:sir_plantalot)
    @spike = plants(:spike)
  end

  test 'show requires authentication' do
    get api_v1_journal_calendar_path, as: :json
    assert_response :unauthorized
  end

  test 'show returns the compact events payload' do
    @sir.care_logs.create!(care_type: 'watering', performed_at: 1.day.ago)

    get api_v1_journal_calendar_path, headers: auth_headers(@john), as: :json

    assert_response :ok
    body = response.parsed_body
    assert body.key?('events')
    assert body.key?('scheduled')
    assert(body['events'].all? { |event| event.key?('occurred_at') && event.key?('kind') })
  end

  test 'show includes upcoming scheduled care' do
    @spike.update_columns(last_watered_at: 1.day.ago, calculated_watering_days: 7, last_fed_at: nil,
                         calculated_feeding_days: nil)

    get api_v1_journal_calendar_path(
      plant_ids: @spike.id, kinds: 'water', date_from: Date.current.iso8601, date_to: (Date.current + 14).iso8601
    ), headers: auth_headers(@john), as: :json

    assert_response :ok
    scheduled = response.parsed_body['scheduled']
    assert_not_empty scheduled
    assert(scheduled.all? { |entry| entry['kind'] == 'water' && entry.key?('date') && entry.key?('state') })
  end

  test 'show filtered to a kind with no entries yet is empty, with a full set of counts' do
    get api_v1_journal_calendar_path(kinds: 'rain', date_from: 30.days.ago.to_date, date_to: Date.current),
      headers: auth_headers(@john), as: :json

    assert_response :ok
    assert_empty response.parsed_body['events']
    assert_empty response.parsed_body['scheduled']
    assert_equal JournalStream::KINDS, response.parsed_body.dig('summary', 'kind_counts').keys
  end

  test 'show scopes events to current_user' do
    @sir.care_logs.create!(care_type: 'watering', performed_at: 1.day.ago)

    get api_v1_journal_calendar_path, headers: auth_headers(@jane), as: :json

    assert_response :ok
    assert_empty response.parsed_body['events']
  end

  test 'show narrows to the date window' do
    # @spike carries no care fixtures, so the count stays exact.
    @spike.care_logs.create!(care_type: 'watering', performed_at: 2.days.ago)
    @spike.care_logs.create!(care_type: 'watering', performed_at: 40.days.ago)

    get api_v1_journal_calendar_path(
      plant_ids: @spike.id, kinds: 'water', date_from: 7.days.ago.to_date.iso8601, date_to: Date.current.iso8601
    ), headers: auth_headers(@john), as: :json

    assert_response :ok
    assert_equal 1, response.parsed_body['events'].size
  end

  test 'show ships a window-scoped summary for the stats rail' do
    @spike.care_logs.create!(care_type: 'watering', performed_at: 2.days.ago)
    @spike.care_logs.create!(care_type: 'watering', performed_at: 40.days.ago)

    get api_v1_journal_calendar_path(
      plant_ids: @spike.id, kinds: 'water', date_from: 7.days.ago.to_date.iso8601, date_to: Date.current.iso8601
    ), headers: auth_headers(@john), as: :json

    assert_response :ok
    summary = response.parsed_body['summary']
    assert_equal 1, summary['entry_count']
    assert_equal 1, summary['kind_counts']['water']
    assert summary.key?('top_plants')
    assert summary.key?('streak')
  end

  test 'show returns nothing for another users plant_ids' do
    janes_plant = Plant.create!(space: spaces(:janes_kitchen), species: species(:monstera), nickname: 'Janes Monstera')
    janes_plant.care_logs.create!(care_type: CareLog::WATERING, performed_at: 1.day.ago)

    get api_v1_journal_calendar_path(
      plant_ids: janes_plant.id, date_from: 7.days.ago.to_date.iso8601, date_to: 30.days.from_now.to_date.iso8601
    ), headers: auth_headers(@john), as: :json

    assert_response :ok
    assert_empty response.parsed_body['events']
    assert_empty response.parsed_body['scheduled']
  end
end
