# frozen_string_literal: true

require 'test_helper'

class Api::V1::Spaces::ArchivesControllerTest < ActionDispatch::IntegrationTest
  setup do
    @user = users(:john)
    @empty_space = @user.spaces.create!(name: 'Spare Room')
  end

  test 'create refuses a space that still has plants' do
    space = spaces(:living_room)

    post api_v1_space_archive_path(space), headers: auth_headers(@user), as: :json

    assert_response :unprocessable_content
    assert_equal [I18n.t('activerecord.errors.models.space.has_plants')], response.parsed_body['errors']['base']
    assert_nil space.reload.archived_at
  end

  test 'create archives an empty space' do
    post api_v1_space_archive_path(@empty_space), headers: auth_headers(@user), as: :json

    assert_response :ok
    assert_not_nil response.parsed_body['archived_at']
    assert @empty_space.reload.archived?
  end

  test 'destroy restores an archived space' do
    @empty_space.update!(archived_at: 1.day.ago)

    delete api_v1_space_archive_path(@empty_space), headers: auth_headers(@user), as: :json

    assert_response :ok
    assert_nil response.parsed_body['archived_at']
    assert_not @empty_space.reload.archived?
  end

  test "create cannot archive another user's space" do
    post api_v1_space_archive_path(spaces(:janes_kitchen)), headers: auth_headers(@user), as: :json

    assert_response :not_found
    assert_nil spaces(:janes_kitchen).reload.archived_at
  end

  test "destroy cannot restore another user's space" do
    space = spaces(:janes_kitchen)
    space.plants.destroy_all
    space.update!(archived_at: 1.day.ago)

    delete api_v1_space_archive_path(space), headers: auth_headers(@user), as: :json

    assert_response :not_found
    assert space.reload.archived?
  end
end
