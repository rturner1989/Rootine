# frozen_string_literal: true

require 'test_helper'

# A limit is only as good as its worst request shape, so these send each limited
# request every way Rails will read it.
class RequestLimitsTest < ActionDispatch::IntegrationTest
  EMAIL = 'john@doe.com'
  FORM = 'application/x-www-form-urlencoded'
  JSON_TYPE = 'application/json'

  setup do
    @john = users(:john)
    @jane = users(:jane)
  end

  %w[json bare_json decoy form query mixed].each do |shape|
    test "the 11th sign-in for one email is refused, sent as #{shape}, each from a new address" do
      with_throttling do
        10.times { |attempt| send_email('/api/v1/session', 'session', shape, attempt) }
        assert_response :unauthorized

        send_email('/api/v1/session', 'session', shape, 10)
        assert_response :too_many_requests
      end
    end

    test "the 4th reset request for one email is refused, sent as #{shape}, each from a new address" do
      with_throttling do
        3.times { |attempt| send_email('/api/v1/password_resets', 'password_reset', shape, attempt) }
        assert_response :accepted

        send_email('/api/v1/password_resets', 'password_reset', shape, 3)
        assert_response :too_many_requests
      end
    end
  end

  test 'capitals and spaces in the email share one count' do
    with_throttling do
      10.times { |attempt| post_json('/api/v1/session', { session: { email: [' JOHN@doe.com ', EMAIL][attempt % 2], password: 'x' } }, attempt) }

      post_json('/api/v1/session', { session: { email: EMAIL, password: 'x' } }, 10)
      assert_response :too_many_requests
    end
  end

  test 'a .json path does not exist, so it gives no extra tries' do
    %w[/api/v1/session.json /api/v1/password_resets.json /api/v1/registration.json].each do |path|
      post path, params: { session: { email: EMAIL, password: 'greenthumb99' } }.to_json, headers: { 'CONTENT_TYPE' => JSON_TYPE }
      assert_response :not_found
    end

    get '/api/v1/species.json', params: { q: 'fern' }, headers: auth_headers(@john)
    assert_response :not_found
  end

  test 'a trailing slash shares the count of the path without it' do
    with_throttling do
      10.times { |attempt| post_json('/api/v1/session/', { session: { email: EMAIL, password: 'x' } }, attempt) }

      post_json('/api/v1/session', { session: { email: EMAIL, password: 'x' } }, 10)
      assert_response :too_many_requests
    end
  end

  test 'a body the limiter cannot read is refused by the controller, and still counts against the address' do
    answers = {
      '{"session":' => :bad_request,
      '[1, 2]' => :bad_request,
      '{"session": "text"}' => :bad_request,
      '{"session": {"email": ["john@doe.com"], "password": "greenthumb99"}}' => :unauthorized,
      '{"session": {"email": {"a": "john@doe.com"}, "password": "greenthumb99"}}' => :unauthorized
    }

    with_production_error_pages do
      with_throttling do
        answers.cycle(6) do |body, answer|
          post '/api/v1/session', params: body, headers: { 'CONTENT_TYPE' => JSON_TYPE }
          assert_response answer
        end

        post_json('/api/v1/session', { session: { email: 'someone@else.com', password: 'x' } }, nil)
        assert_response :too_many_requests
      end
    end
  end

  test 'a content type or form body the limiter cannot read still counts against the address' do
    oversized_boundary = "multipart/form-data; boundary=#{'a' * 300}"

    with_production_error_pages do
      with_throttling do
        15.times do
          post '/api/v1/session', params: 'x', headers: { 'CONTENT_TYPE' => 'nonsense' }
          assert_response :not_acceptable

          # Raised by the controller's own read, which only runs once the limiter has let it through.
          assert_raises(Rack::Multipart::BoundaryTooLongError) do
            post '/api/v1/session', params: 'x', headers: { 'CONTENT_TYPE' => oversized_boundary }
          end
        end

        post_json('/api/v1/session', { session: { email: 'someone@else.com', password: 'x' } }, nil)
        assert_response :too_many_requests
      end
    end
  end

  test 'the controller still reads the body after the limiter has' do
    with_throttling do
      post_json('/api/v1/session', { session: { email: EMAIL, password: 'greenthumb99' } }, 0)
      assert_response :ok

      post '/api/v1/session', params: { session: { email: EMAIL, password: 'greenthumb99' } }
      assert_response :ok
    end
  end

  test 'a species search sent in the body counts like one in the address' do
    without_perenual_key do
      with_throttling do
        body = { q: 'fern' }.to_json
        json_body = { 'rack.input' => StringIO.new(body), 'CONTENT_LENGTH' => body.bytesize.to_s, 'CONTENT_TYPE' => JSON_TYPE }
        30.times { get '/api/v1/species', headers: auth_headers(@john), env: json_body }
        assert_response :ok

        get '/api/v1/species', headers: auth_headers(@john), env: json_body
        assert_response :too_many_requests
      end
    end
  end

  test 'a HEAD request runs the search, so it counts like a GET' do
    without_perenual_key do
      with_throttling do
        30.times { head '/api/v1/species?q=fern', headers: auth_headers(@john) }
        assert_response :ok

        head '/api/v1/species?q=fern', headers: auth_headers(@john)
        assert_response :too_many_requests
      end
    end
  end

  test 'local searches are never counted, however they are sent' do
    with_throttling do
      body = { q: 'fern', scope: 'local' }.to_json
      json_body = { 'rack.input' => StringIO.new(body), 'CONTENT_LENGTH' => body.bytesize.to_s, 'CONTENT_TYPE' => JSON_TYPE }
      31.times { get '/api/v1/species?q=fern&scope=local', headers: auth_headers(@john) }
      assert_response :ok

      31.times { head '/api/v1/species?q=fern&scope=local', headers: auth_headers(@john) }
      assert_response :ok

      31.times { get '/api/v1/species', headers: auth_headers(@john), env: json_body }
      assert_response :ok
    end
  end

  # Signed out on purpose: the limiter counts the request before the controller
  # turns it away, so nothing here reaches Perenual.
  {
    'an ordinary search' => '/api/v1/species?q=fern',
    'a lookup that says scope=local' => '/api/v1/species/lookup?perenual_id=42&scope=local',
    'a local search that names a perenual_id' => '/api/v1/species?q=fern&scope=local&perenual_id=42',
    'a scope that is not exactly local' => '/api/v1/species?q=fern&scope[]=local'
  }.each do |name, path|
    test "the 31st request is refused for #{name}" do
      with_throttling do
        30.times { get path }
        assert_response :unauthorized

        get path
        assert_response :too_many_requests
      end
    end
  end

  test 'the 11th guess at the current password is refused, spread over the three actions' do
    with_throttling do
      10.times do |attempt|
        guess_current_password(@john, attempt)
        assert_response :unprocessable_content
      end

      3.times do |action|
        guess_current_password(@john, action)
        assert_response :too_many_requests
      end

      guess_current_password(@jane, 0)
      assert_response :unprocessable_content
    end
    assert User.exists?(@john.id)
  end

  test 'a guess counts however it is sent' do
    with_throttling do
      10.times do |attempt|
        if attempt.even?
          delete '/api/v1/profile?current_password=wrong', headers: auth_headers(@john)
        else
          delete '/api/v1/profile', params: { current_password: 'wrong' }, headers: auth_headers(@john)
        end
        assert_response :unprocessable_content
      end

      delete '/api/v1/profile', params: { current_password: 'wrong' }, headers: auth_headers(@john), as: :json
      assert_response :too_many_requests
    end
  end

  test 'saves that carry no current password never use up a try' do
    with_throttling do
      20.times do |attempt|
        patch '/api/v1/profile', params: { user: { name: "John #{attempt}" } }, headers: auth_headers(@john), as: :json
        assert_response :ok
      end

      guess_current_password(@john, 0)
      assert_response :unprocessable_content
    end
  end

  # The detailed error page can't render a request whose body it can't parse.
  private def with_production_error_pages
    config = Rails.application.env_config
    detailed = config['action_dispatch.show_detailed_exceptions']
    config['action_dispatch.show_detailed_exceptions'] = false
    yield
  ensure
    config['action_dispatch.show_detailed_exceptions'] = detailed
  end

  private def send_email(path, key, shape, attempt)
    shape = %w[json bare_json decoy form query][attempt % 5] if shape == 'mixed'
    fields = { email: EMAIL, password: 'wrong' }

    case shape
    when 'json' then post_json(path, { key => fields }, attempt)
    when 'bare_json' then post_json(path, fields, attempt)
    when 'decoy' then post_json("#{path}?email=decoy#{attempt}@example.com", fields, attempt)
    when 'form' then post path, params: { key => fields }, headers: address(attempt).merge('CONTENT_TYPE' => FORM)
    when 'query' then post "#{path}?#{{ key => fields }.to_query}", headers: address(attempt)
    end
  end

  private def post_json(path, body, attempt)
    post path, params: body.to_json, headers: address(attempt).merge('CONTENT_TYPE' => JSON_TYPE)
  end

  private def address(attempt)
    attempt ? { 'REMOTE_ADDR' => "10.0.0.#{attempt + 1}" } : {}
  end

  private def guess_current_password(user, action)
    guess = { current_password: 'wrong' }

    case action % 3
    when 0 then delete '/api/v1/profile', params: guess, headers: auth_headers(user), as: :json
    when 1 then patch '/api/v1/profile', params: { **guess, user: { email: 'new@doe.com' } }, headers: auth_headers(user), as: :json
    when 2
      patch '/api/v1/profile/password', headers: auth_headers(user), as: :json,
        params: { **guess, user: { password: 'newpassword1', password_confirmation: 'newpassword1' } }
    end
  end
end
