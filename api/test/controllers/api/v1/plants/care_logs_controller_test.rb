# frozen_string_literal: true

require 'test_helper'

class Api::V1::Plants::CareLogsControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:john)
    @plant = plants(:sir_plantalot)
  end

  test 'index returns care logs for plant' do
    get api_v1_plant_care_logs_path(@plant), headers: auth_headers(@user), as: :json

    assert_response :ok
    json = response.parsed_body
    assert_equal 2, json.length
  end

  test 'index orders chronologically descending' do
    get api_v1_plant_care_logs_path(@plant), headers: auth_headers(@user), as: :json

    json = response.parsed_body
    first_time = Time.zone.parse(json[0]['performed_at'])
    second_time = Time.zone.parse(json[1]['performed_at'])
    assert first_time > second_time
  end

  test 'index filters by care_type' do
    @plant.care_logs.create!(care_type: 'feeding', performed_at: 1.day.ago)

    get api_v1_plant_care_logs_path(@plant, care_type: 'feeding'), headers: auth_headers(@user), as: :json

    json = response.parsed_body
    assert(json.all? { |log| log['care_type'] == 'feeding' })
  end

  test 'index requires authentication' do
    get api_v1_plant_care_logs_path(@plant), as: :json

    assert_response :unauthorized
  end

  test 'cannot access other users plant care logs' do
    other = users(:jane)

    get api_v1_plant_care_logs_path(@plant), headers: auth_headers(other), as: :json

    assert_response :not_found
  end

  test 'create watering log' do
    assert_difference('CareLog.count', 1) do
      post api_v1_plant_care_logs_path(@plant), headers: auth_headers(@user),
        params: { care_log: { care_type: 'watering' } }, as: :json
    end

    assert_response :created
  end

  test 'create updates plant last_watered_at' do
    post api_v1_plant_care_logs_path(@plant), headers: auth_headers(@user),
      params: { care_log: { care_type: 'watering' } }, as: :json

    assert_in_delta Time.current, @plant.reload.last_watered_at, 2.seconds
  end

  test 'create feeding log updates last_fed_at' do
    post api_v1_plant_care_logs_path(@plant), headers: auth_headers(@user),
      params: { care_log: { care_type: 'feeding' } }, as: :json

    assert_in_delta Time.current, @plant.reload.last_fed_at, 2.seconds
  end

  test 'create with notes' do
    post api_v1_plant_care_logs_path(@plant), headers: auth_headers(@user),
      params: { care_log: { care_type: 'watering', notes: 'Extra water today' } }, as: :json

    assert_response :created
    json = response.parsed_body
    assert_equal 'Extra water today', json['notes']
  end

  test 'create keeps the narration apart from the notes, and index returns both' do
    post api_v1_plant_care_logs_path(@plant), headers: auth_headers(@user),
      params: { care_log: { care_type: 'watering', notes: 'Extra water', narration: 'Unmoved.' } }, as: :json

    assert_response :created
    assert_equal ['Extra water', 'Unmoved.'], response.parsed_body.values_at('notes', 'narration')

    get api_v1_plant_care_logs_path(@plant), headers: auth_headers(@user), as: :json

    assert_equal ['Unmoved.', nil, nil], response.parsed_body.pluck('narration')
  end

  test 'create rejects a narration over the limit with a field error' do
    assert_no_difference('CareLog.count') do
      post api_v1_plant_care_logs_path(@plant), headers: auth_headers(@user),
        params: { care_log: { care_type: 'watering', narration: 'x' * 256 } }, as: :json
    end

    assert_response :unprocessable_content
    assert response.parsed_body['errors']['narration'].present?
  end

  test 'create with invalid care_type fails' do
    post api_v1_plant_care_logs_path(@plant), headers: auth_headers(@user),
      params: { care_log: { care_type: 'invalid' } }, as: :json

    assert_response :unprocessable_content
  end

  test 'cannot create on other users plant' do
    other = users(:jane)

    post api_v1_plant_care_logs_path(@plant), headers: auth_headers(other),
      params: { care_log: { care_type: 'watering' } }, as: :json

    assert_response :not_found
  end

  test 'create rejects a future performed_on with a field error and leaves the plant alone' do
    assert_care_log_rejected(Date.current + 1.day)
  end

  test 'create rejects a performed_on more than 12 months ago with a field error and leaves the plant alone' do
    assert_care_log_rejected(13.months.ago.to_date)
  end

  test 'create ignores a client-sent performed_at and stamps the server time' do
    freeze_time do
      post api_v1_plant_care_logs_path(@plant), headers: auth_headers(@user),
        params: { care_log: { care_type: CareLog::WATERING, performed_at: 2.hours.from_now.iso8601 } }, as: :json

      assert_response :created
      assert_equal Time.current, CareLog.find(response.parsed_body['id']).performed_at
    end
  end

  test 'create with performed_on today stamps the server time in the user zone, whatever the UTC date' do
    @user.update!(timezone: 'Pacific/Kiritimati')

    travel_to Time.utc(2026, 5, 1, 12) do
      post_performed_on('2026-05-02')

      assert_response :created
      assert_equal Time.current, CareLog.find(response.parsed_body['id']).performed_at
    end
  end

  test 'create with an earlier performed_on lands at noon that day in the user zone' do
    @user.update!(timezone: 'Pacific/Kiritimati')

    travel_to Time.utc(2026, 5, 1, 12) do
      post_performed_on('2026-04-28')

      assert_response :created
      expected = ActiveSupport::TimeZone['Pacific/Kiritimati'].local(2026, 4, 28, 12)
      assert_equal expected, CareLog.find(response.parsed_body['id']).performed_at
    end
  end

  test 'create rejects a performed_on after today in the user zone' do
    @user.update!(timezone: 'Pacific/Kiritimati')

    travel_to Time.utc(2026, 5, 1, 12) do
      assert_no_difference('CareLog.count') { post_performed_on('2026-05-03') }

      assert_response :unprocessable_content
      assert response.parsed_body['errors']['performed_at'].present?
    end
  end

  test 'create rejects a performed_on that is not a date, whatever its JSON type' do
    ['someday', 5, true].each do |value|
      assert_no_difference('CareLog.count') { post_performed_on(value) }

      assert_response :unprocessable_content
      assert response.parsed_body['errors']['performed_on'].present?, "expected a field error for #{value.inspect}"
    end
  end

  private def post_performed_on(day)
    post api_v1_plant_care_logs_path(@plant), headers: auth_headers(@user),
      params: { care_log: { care_type: CareLog::WATERING, performed_on: day } }, as: :json
  end

  private def assert_care_log_rejected(performed_on)
    anchor = @plant.last_watered_at

    assert_no_difference('CareLog.count') do
      post api_v1_plant_care_logs_path(@plant), headers: auth_headers(@user),
        params: { care_log: { care_type: CareLog::WATERING, performed_on: performed_on.iso8601 } }, as: :json
    end

    assert_response :unprocessable_content
    assert response.parsed_body['errors']['performed_at'].present?
    assert_equal anchor, @plant.reload.last_watered_at
  end
end
