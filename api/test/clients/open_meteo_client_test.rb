# frozen_string_literal: true

require 'test_helper'

class OpenMeteoClientTest < ActiveSupport::TestCase
  def stub_connection(body)
    Faraday.new do |f|
      f.response :json, content_type: 'application/json'
      f.adapter :test do |stub|
        stub.get('forecast') { [200, { 'Content-Type' => 'application/json' }, body] }
      end
    end
  end

  def rain_by_date(body)
    OpenMeteoClient.new(connection: stub_connection(body.to_json)).rain_by_date(latitude: 0, longitude: 0)
  end

  def daily_body(weather_codes:, highs:, mins: nil, precip_prob: nil, precip_sum: nil, times: nil, current_code: 0, current_temp: 22.0)
    times ||= weather_codes.each_index.map { |i| (Date.current + i).to_s }
    {
      'current' => { 'temperature_2m' => current_temp, 'weather_code' => current_code },
      'daily' => {
        'time' => times,
        'weather_code' => weather_codes,
        'temperature_2m_max' => highs,
        'temperature_2m_min' => mins || highs.map { |h| h - 6 },
        'precipitation_sum' => precip_sum || Array.new(weather_codes.length, 0),
        'precipitation_probability_max' => precip_prob || Array.new(weather_codes.length, 0)
      }
    }
  end

  test 'forecast maps current weather + 7-day daily payload' do
    body = daily_body(weather_codes: [0, 3, 61], highs: [22, 19, 14])

    client = OpenMeteoClient.new(connection: stub_connection(body.to_json))
    forecast = client.forecast(latitude: 51.48, longitude: -0.0)

    assert_equal 'Clear', forecast[:today][:label]
    assert_equal 'heat', forecast[:today][:scheme]
    assert_equal 22, forecast[:today][:temperature]

    assert_equal 3, forecast[:week].length
    assert_equal 'Light rain', forecast[:week][2][:label]
    assert_equal 'sky', forecast[:week][2][:scheme]
    assert_equal 14, forecast[:week][2][:temperature]
  end

  test 'today payload exposes overnight_low + next_day + rain_probability' do
    body = daily_body(weather_codes: [0, 61], highs: [22, 18], mins: [15, 13], precip_prob: [10, 80])

    client = OpenMeteoClient.new(connection: stub_connection(body.to_json))
    today = client.forecast(latitude: 0, longitude: 0)[:today]

    assert_equal 15, today[:overnight_low]
    assert_equal 10, today[:rain_probability]
    assert_equal 'Light rain', today[:next_day][:label]
    assert_equal 18, today[:next_day][:temperature]
    assert_equal 80, today[:next_day][:rain_probability]
  end

  test 'advice line: rain probability >= 60 → skip outdoor watering' do
    body = daily_body(weather_codes: [61], highs: [16], precip_prob: [85])

    client = OpenMeteoClient.new(connection: stub_connection(body.to_json))
    advice = client.forecast(latitude: 0, longitude: 0)[:today][:advice]

    assert_match(/Rain forecast/, advice)
  end

  test 'the rain advice starts at the chance of rain that holds a watering' do
    advice = [59, 60].map do |probability|
      body = daily_body(weather_codes: [61], highs: [16], precip_prob: [probability])
      OpenMeteoClient.new(connection: stub_connection(body.to_json)).forecast(latitude: 0, longitude: 0)[:today][:advice]
    end

    assert_equal 60, Space::RAIN_EXPECTED_PROBABILITY
    assert_no_match(/Rain forecast/, advice.first)
    assert_match(/Rain forecast/, advice.last)
  end

  test 'advice line: bright + warm → plants need help' do
    body = daily_body(weather_codes: [0], highs: [22], precip_prob: [5], current_code: 0, current_temp: 22.0)

    client = OpenMeteoClient.new(connection: stub_connection(body.to_json))
    advice = client.forecast(latitude: 0, longitude: 0)[:today][:advice]

    assert_match(/Bright day/, advice)
  end

  test 'advice line: hot day → check moisture twice' do
    body = daily_body(weather_codes: [0], highs: [30], precip_prob: [0])

    client = OpenMeteoClient.new(connection: stub_connection(body.to_json))
    advice = client.forecast(latitude: 0, longitude: 0)[:today][:advice]

    assert_match(/Hot day/, advice)
  end

  test 'advice line: cold day → bring tender plants in' do
    body = daily_body(weather_codes: [3], highs: [3], precip_prob: [0])

    client = OpenMeteoClient.new(connection: stub_connection(body.to_json))
    advice = client.forecast(latitude: 0, longitude: 0)[:today][:advice]

    assert_match(/Cold day/, advice)
  end

  test 'forecast returns nil + logs when upstream errors' do
    failing = Faraday.new do |f|
      f.adapter :test do |stub|
        stub.get('forecast') { [500, {}, ''] }
      end
      f.response :raise_error
    end

    client = OpenMeteoClient.new(connection: failing)
    assert_nil client.forecast(latitude: 0, longitude: 0)
  end

  test 'forecast returns nil when the provider times out' do
    hanging = Faraday.new do |f|
      f.adapter :test do |stub|
        stub.get('forecast') { raise Faraday::TimeoutError, 'read timeout' }
      end
    end

    assert_nil OpenMeteoClient.new(connection: hanging).forecast(latitude: 0, longitude: 0)
  end

  test 'rain_by_date dates each day where the location is' do
    rain = rain_by_date('timezone' => 'Pacific/Auckland',
                        'daily' => { 'time' => %w[2026-12-09 2026-12-10], 'precipitation_sum' => [6.8, 0.2],
                                     'precipitation_probability_max' => [90, 60] })

    assert_equal Date.new(2026, 12, 10), rain[:today]
    assert_equal ActiveSupport::TimeZone['Pacific/Auckland'], rain[:time_zone]
    assert_equal({ Date.new(2026, 12, 9) => { rainfall_mm: 6.8, rain_probability: 90 },
                   Date.new(2026, 12, 10) => { rainfall_mm: 0.2, rain_probability: 60 } }, rain[:days])
  end

  test 'rain_by_date asks for yesterday and today only, on the location\'s own calendar' do
    params = nil
    connection = Faraday.new do |f|
      f.adapter :test do |stub|
        stub.get('forecast') do |env|
          params = env.params
          [200, {}, {}]
        end
      end
    end

    OpenMeteoClient.new(connection: connection).rain_by_date(latitude: 64.15, longitude: -21.94)

    expected = { 'latitude' => '64.15', 'longitude' => '-21.94', 'daily' => 'precipitation_sum,precipitation_probability_max',
                 'timezone' => 'auto', 'past_days' => '1', 'forecast_days' => '1' }
    assert_equal expected, params
  end

  test 'rain_by_date leaves a missing amount or chance nil, and is nil without dates or a zone' do
    dates = %w[2026-12-09 2026-12-10]

    [{ 'precipitation_sum' => [nil, 0.2] }, { 'precipitation_sum' => [] }, {}].each do |amounts|
      rain = rain_by_date('timezone' => 'UTC', 'daily' => { 'time' => dates }.merge(amounts))
      assert_nil rain[:days][Date.new(2026, 12, 9)][:rainfall_mm]
      assert_nil rain[:days][Date.new(2026, 12, 10)][:rain_probability]
    end

    assert_nil rain_by_date({})
    assert_nil rain_by_date('timezone' => 'UTC', 'daily' => { 'time' => [] })
    assert_nil rain_by_date('daily' => { 'time' => dates, 'precipitation_sum' => [6.8, 0.2] })
    assert_nil rain_by_date('timezone' => 'Nowhere/Land', 'daily' => { 'time' => dates, 'precipitation_sum' => [6.8, 0.2] })
  end

  test 'a failed request is nil and keeps the coordinates out of the log' do
    failures = [-> { [500, {}, ''] }, -> { raise Faraday::TimeoutError, 'latitude=64.1466' }]
    output = StringIO.new
    logger = Logger.new(output)
    Rails.logger.broadcast_to(logger)

    failures.each do |failure|
      failing = Faraday.new(url: OpenMeteoClient::BASE_URL) do |f|
        f.adapter(:test) { |stub| stub.get('/v1/forecast') { failure.call } }
        f.response :raise_error
      end
      client = OpenMeteoClient.new(connection: failing)
      assert_nil client.rain_by_date(latitude: 64.1466, longitude: -21.9426)
      assert_nil client.forecast(latitude: 64.1466, longitude: -21.9426)
    end

    assert_equal 2, output.string.scan('Open-Meteo rain request failed').size
    assert_equal 2, output.string.scan('Open-Meteo forecast failed').size
    assert_no_match(/64\.1466|21\.9426/, output.string)
  ensure
    Rails.logger.stop_broadcasting_to(logger)
  end

  test 'the real connection carries open and read timeouts' do
    options = OpenMeteoClient.new.instance_variable_get(:@conn).options

    assert_equal OpenMeteoClient::OPEN_TIMEOUT, options.open_timeout
    assert_equal OpenMeteoClient::READ_TIMEOUT, options.read_timeout
  end

  test 'unknown weather_code falls back to UNKNOWN_CODE label' do
    body = {
      'current' => { 'temperature_2m' => 18.0, 'weather_code' => 999 },
      'daily' => { 'time' => [], 'weather_code' => [], 'temperature_2m_max' => [], 'temperature_2m_min' => [],
                   'precipitation_sum' => [], 'precipitation_probability_max' => [] }
    }
    client = OpenMeteoClient.new(connection: stub_connection(body.to_json))
    forecast = client.forecast(latitude: 0, longitude: 0)
    assert_equal 'Unknown', forecast[:today][:label]
  end
end
