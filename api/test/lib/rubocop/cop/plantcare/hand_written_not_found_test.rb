# frozen_string_literal: true

require_relative '../../cop_test_helper'

class RuboCop::Cop::Plantcare::HandWrittenNotFoundTest < ActiveSupport::TestCase
  include CopTestHelper

  def cop_class = RuboCop::Cop::Plantcare::HandWrittenNotFound

  test 'flags the scoped find_by and the 404 written after it' do
    assert_offense(<<~RUBY, count: 2)
      @space = current_user.spaces.find_by(id: params[:id])
      render json: { error: 'Not found' }, status: :not_found unless @space
    RUBY
  end

  test 'flags a find_by at the end of a longer scope' do
    assert_offense("current_user.plants.includes(:space).find_by(id: params[:id], archived_at: nil)\n")
  end

  test 'flags a scope that starts from a model' do
    assert_offense("Space.where(user: current_user).find_by(id: params[:id])\n")
  end

  test 'flags a 404 by number and through head' do
    assert_offense(<<~RUBY, count: 3)
      render json: { error: 'Not found' }, status: 404
      head :not_found
      head 404
    RUBY
  end

  test 'allows find, and raising where there is no find to miss' do
    assert_no_offense(<<~RUBY)
      @space = current_user.spaces.find(params[:id])
      species = Species.find_or_fetch_from_api(params[:perenual_id]) || raise(ActiveRecord::RecordNotFound)
    RUBY
  end

  test 'allows find_by on a bare model, which nobody owns' do
    assert_no_offense(<<~RUBY)
      User.find_by(id: payload[:user_id])
      ::Species.find_by(id: params.dig(:plant, :species_id).to_s)
    RUBY
  end

  test 'allows find_by on another column and other statuses' do
    assert_no_offense(<<~RUBY)
      current_user.achievements.find_by(kind: 'first_plant')
      render json: { errors: { species: ['is unknown'] } }, status: :unprocessable_content
      head :no_content
    RUBY
  end
end
