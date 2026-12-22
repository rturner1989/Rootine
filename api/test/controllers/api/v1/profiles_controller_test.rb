# frozen_string_literal: true

require 'test_helper'

class Api::V1::ProfilesControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:john)
  end

  test 'show requires authentication' do
    get api_v1_profile_path, as: :json

    assert_response :unauthorized
  end

  test 'show returns current user' do
    get api_v1_profile_path, headers: auth_headers(@user), as: :json

    assert_response :ok
    json = response.parsed_body
    assert_equal @user.email, json['email']
    assert_equal @user.name, json['name']
    assert_nil json['password_digest']
  end

  test 'update profile fields' do
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { name: 'Updated Name', timezone: 'America/New_York' } }, as: :json

    assert_response :ok
    @user.reload
    assert_equal 'Updated Name', @user.name
    assert_equal 'America/New_York', @user.timezone
    assert response.parsed_body.key?('stats'), 'profile update payload must include stats'
  end

  test 'update with invalid email returns error' do
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { current_password: 'greenthumb99', user: { email: 'not-an-email' } }, as: :json

    assert_response :unprocessable_content
    assert_equal ['is invalid'], response.parsed_body['errors']['email']
  end

  test "changing to another account's email, in any capitals, is refused on email" do
    ['jane@doe.com', 'JANE@DOE.COM', ' Jane@Doe.com '].each do |email|
      patch api_v1_profile_path, headers: auth_headers(@user),
        params: { current_password: 'greenthumb99', user: { email: email } }, as: :json

      assert_response :unprocessable_content
      assert_equal ['has already been taken'], response.parsed_body['errors']['email']
      assert_equal 'john@doe.com', @user.reload.email
    end
  end

  test 'changing the email with a missing or wrong password saves nothing' do
    [{}, { current_password: '' }, { current_password: 'wrong-password' }].each do |password_params|
      patch api_v1_profile_path, headers: auth_headers(@user),
        params: { user: { name: 'Updated Name', email: 'new@doe.com' }, **password_params }, as: :json

      assert_response :unprocessable_content
      assert_equal({ 'current_password' => ['is incorrect'] }, response.parsed_body['errors'])
      @user.reload
      assert_equal 'john@doe.com', @user.email
      assert_equal 'John Doe', @user.name
    end
  end

  test 'changing the email with the right password saves it, and signing in uses it' do
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { current_password: 'greenthumb99', user: { email: ' New@Doe.com ' } }, as: :json

    assert_response :ok
    assert_equal 'new@doe.com', response.parsed_body['email']

    post api_v1_session_path, params: { session: { email: 'new@doe.com', password: 'greenthumb99' } }, as: :json

    assert_response :ok
    assert_equal @user.id, response.parsed_body['user']['id']
  end

  test 'sending the same email, however it is typed, needs no password' do
    ['john@doe.com', 'JOHN@DOE.COM', ' john@doe.com '].each_with_index do |email, index|
      patch api_v1_profile_path, headers: auth_headers(@user),
        params: { user: { name: "Updated Name #{index}", email: email } }, as: :json

      assert_response :ok
      @user.reload
      assert_equal "Updated Name #{index}", @user.name
      assert_equal 'john@doe.com', @user.email
    end
  end

  test 'a null email still needs the password' do
    patch api_v1_profile_path, headers: auth_headers(@user), params: { user: { email: nil } }, as: :json

    assert_response :unprocessable_content
    assert_equal ['is incorrect'], response.parsed_body['errors']['current_password']
  end

  test 'update without a user is a bad request' do
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { current_password: 'greenthumb99' }, as: :json

    assert_response :bad_request
  end

  test 'update onboarding_intent and onboarding_step_reached' do
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { onboarding_intent: 'just_starting', onboarding_step_reached: 4 } }, as: :json

    assert_response :ok
    @user.reload
    assert_equal 'just_starting', @user.onboarding_intent
    assert_equal 4, @user.onboarding_step_reached
  end

  test 'update with invalid onboarding_intent returns 422' do
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { onboarding_intent: 'garbage' } }, as: :json

    assert_response :unprocessable_content
    json = response.parsed_body
    assert_includes json['errors']['onboarding_intent'], 'is not included in the list'
  end

  test 'update accepts an IANA timezone the browser reports' do
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { timezone: 'America/Argentina/Buenos_Aires' } }, as: :json

    assert_response :ok
    assert_equal 'America/Argentina/Buenos_Aires', @user.reload.timezone
  end

  test 'update with an unknown timezone returns 422' do
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { timezone: 'Mars/Olympus_Mons' } }, as: :json

    assert_response :unprocessable_content
    assert_includes response.parsed_body['errors']['timezone'], 'is invalid'
    assert_equal 'UTC', @user.reload.timezone
  end

  test 'show returns notification preferences defaulting to opted in' do
    get api_v1_profile_path, headers: auth_headers(@user), as: :json

    assert_response :ok
    json = response.parsed_body
    assert json['notify_care_reminders']
    assert json['notify_achievements']
  end

  test 'show returns the stats the Me page renders' do
    get api_v1_profile_path, headers: auth_headers(@user), as: :json

    assert_response :ok
    stats = response.parsed_body['stats']
    assert_equal @user.plants_count, stats['plants_count']
    assert_equal @user.care_logs_count, stats['care_logs_count']
    assert_equal @user.vitality_percent, stats['vitality_percent']
    assert_equal @user.effective_current_care_streak_days, stats['care_streak_days']
    assert_equal @user.created_at.to_date.to_s, response.parsed_body['joined_on']
  end

  test 'update notification preferences' do
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { notify_care_reminders: false, notify_achievements: false } }, as: :json

    assert_response :ok
    @user.reload
    assert_not @user.notify_care_reminders
    assert_not @user.notify_achievements
  end

  test 'show returns the default view preferences' do
    get api_v1_profile_path, headers: auth_headers(@user), as: :json

    assert_response :ok
    json = response.parsed_body
    assert_equal 'house', json['home_view']
    assert_equal [], json['pinned_entry_kinds']
  end

  test 'update view preferences' do
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { home_view: 'simple', pinned_entry_kinds: %w[treated repotted] } }, as: :json

    assert_response :ok
    json = response.parsed_body
    assert_equal 'simple', json['home_view']
    assert_equal %w[treated repotted], json['pinned_entry_kinds']
    @user.reload
    assert_equal 'simple', @user.home_view
    assert_equal %w[treated repotted], @user.pinned_entry_kinds
  end

  test 'update with an unknown or null home_view returns 422 and keeps the saved one' do
    @user.update!(home_view: 'simple')

    ['garden', nil].each do |home_view|
      patch api_v1_profile_path, headers: auth_headers(@user),
        params: { user: { home_view: home_view } }, as: :json

      assert_response :unprocessable_content
      assert_equal ['is not included in the list'], response.parsed_body['errors']['home_view']
      assert_equal 'simple', @user.reload.home_view
    end
  end

  test 'an empty list clears the pinned entry kinds' do
    @user.update!(pinned_entry_kinds: ['pruned'])

    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { pinned_entry_kinds: [] } }, as: :json

    assert_response :ok
    assert_equal [], response.parsed_body['pinned_entry_kinds']
    assert_equal [], @user.reload.pinned_entry_kinds
  end

  test 'null pinned entry kinds are ignored and the rest of the update is saved' do
    @user.update!(pinned_entry_kinds: ['pruned'])

    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { name: 'Updated Name', pinned_entry_kinds: nil } }, as: :json

    assert_response :ok
    @user.reload
    assert_equal 'Updated Name', @user.name
    assert_equal ['pruned'], @user.pinned_entry_kinds
  end

  test 'null pinned entry kinds on their own are an empty request' do
    @user.update!(pinned_entry_kinds: ['pruned'])

    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { pinned_entry_kinds: nil } }, as: :json

    assert_response :bad_request
    assert_equal ['pruned'], @user.reload.pinned_entry_kinds
  end

  test 'one unknown pinned entry kind refuses the whole list' do
    @user.update!(pinned_entry_kinds: ['pruned'])

    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { pinned_entry_kinds: %w[repotted note] } }, as: :json

    assert_response :unprocessable_content
    assert_equal ["include a kind that can't be pinned"], response.parsed_body['errors']['pinned_entry_kinds']
    assert_equal ['pruned'], @user.reload.pinned_entry_kinds
  end

  test 'a pinned entry kind sent twice is saved once, in the order sent' do
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { pinned_entry_kinds: %w[treated cutting treated] } }, as: :json

    assert_response :ok
    assert_equal %w[treated cutting], response.parsed_body['pinned_entry_kinds']
    assert_equal %w[treated cutting], @user.reload.pinned_entry_kinds
  end

  test 'destroy requires authentication' do
    assert_no_difference -> { User.count } do
      delete api_v1_profile_path, params: { current_password: 'greenthumb99' }, as: :json
    end

    assert_response :unauthorized
  end

  test 'destroy requires the current password' do
    assert_no_difference -> { User.count } do
      delete api_v1_profile_path, headers: auth_headers(@user),
        params: { current_password: 'wrong-password' }, as: :json
    end

    assert_response :unprocessable_content
    assert_equal ['is incorrect'], response.parsed_body['errors']['current_password']
  end

  test 'destroy without a password does not delete the account' do
    assert_no_difference -> { User.count } do
      delete api_v1_profile_path, headers: auth_headers(@user), as: :json
    end

    assert_response :unprocessable_content
  end

  test 'destroy deletes the account and cascades its spaces and plants' do
    space = @user.spaces.first
    assert space, 'fixture user must own a space for the cascade assertion to mean anything'

    assert_difference -> { User.count }, -1 do
      assert_difference -> { Space.count }, -@user.spaces.count do
        delete api_v1_profile_path, headers: auth_headers(@user),
          params: { current_password: 'greenthumb99' }, as: :json
      end
    end

    assert_response :no_content
    assert_not Space.exists?(space.id)
  end

  test 'destroy only deletes the current user' do
    other = users(:jane)

    delete api_v1_profile_path, headers: auth_headers(@user),
      params: { current_password: 'greenthumb99' }, as: :json

    assert_response :no_content
    assert User.exists?(other.id)
  end

  test 'update persists latitude, longitude, and location_label' do
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { latitude: 53.4808, longitude: -2.2426, location_label: 'Manchester' } }, as: :json

    assert_response :ok
    json = response.parsed_body
    assert_in_delta 53.4808, json['latitude'], 0.0001
    assert_in_delta(-2.2426, json['longitude'], 0.0001)
    assert_equal 'Manchester', json['location_label']
  end

  test 'a location saved without a label reads back as the saved-location label' do
    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { latitude: 53.4808, longitude: -2.2426, location_label: nil } }, as: :json

    assert_response :ok
    assert_equal User::SAVED_LOCATION_LABEL, response.parsed_body['location_label']
    assert_equal false, response.parsed_body['location_is_default']
  end

  test 'clearing the coordinates falls back to the default location' do
    @user.update!(latitude: 53.4808, longitude: -2.2426, location_label: 'Manchester')

    patch api_v1_profile_path, headers: auth_headers(@user),
      params: { user: { latitude: nil, longitude: nil, location_label: nil } }, as: :json

    assert_response :ok
    json = response.parsed_body
    assert_nil json['latitude']
    assert_equal User::GREENWICH_FALLBACK[:label], json['location_label']
    assert_equal true, json['location_is_default']
  end
end
