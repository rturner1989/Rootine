# frozen_string_literal: true

require 'test_helper'

# rubocop:disable-next Rails/SkipsModelValidations -- update_columns seeds cached aggregate counters under test
class CheckAchievementsJobTest < ActiveJob::TestCase
  setup do
    @user = users(:john)
    @plant = @user.plants.first
    Achievement.where(user: @user).destroy_all
  end

  test 'unlocks first_plant when user has plants and event matches' do
    CheckAchievementsJob.perform_now(
      event: 'plant_created',
      user_id: @user.id,
      source_type: 'Plant',
      source_id: @plant.id
    )
    assert_equal 1, @user.achievements.where(kind: 'first_plant').count
  end

  test 'is a no-op when achievement is already earned' do
    Achievement.create!(user: @user, kind: 'first_plant', earned_at: 1.day.ago)

    assert_no_difference -> { Achievement.count } do
      CheckAchievementsJob.perform_now(
        event: 'plant_created',
        user_id: @user.id,
        source_type: 'Plant',
        source_id: @plant.id
      )
    end
  end

  test 'unlocks streak_7 when cached streak counter clears the threshold' do
    @user.update_columns(current_care_streak_days: 7, longest_care_streak_days: 7, last_care_logged_on: Date.current)

    CheckAchievementsJob.perform_now(event: 'care_logged', user_id: @user.id)
    assert_equal 1, @user.achievements.where(kind: 'care_streak_7').count
  end

  test 'skips streak_30 when streak is below threshold' do
    @user.update_columns(current_care_streak_days: 8, longest_care_streak_days: 8, last_care_logged_on: Date.current)

    CheckAchievementsJob.perform_now(event: 'care_logged', user_id: @user.id)
    assert_equal 1, @user.achievements.where(kind: 'care_streak_7').count
    assert_equal 0, @user.achievements.where(kind: 'care_streak_30').count
  end

  test 'unlocks first_care_log on care_logged event when care_logs_count >= 1' do
    @user.update_columns(care_logs_count: 1)

    CheckAchievementsJob.perform_now(event: 'care_logged', user_id: @user.id)
    assert_equal 1, @user.achievements.where(kind: 'first_care_log').count
  end

  test 'unlocks login_streak_7 on user_logged_in event when streak hits 7' do
    @user.update_columns(current_login_streak_days: 7, longest_login_streak_days: 7, last_login_on: Date.current)

    CheckAchievementsJob.perform_now(event: 'user_logged_in', user_id: @user.id)
    assert_equal 1, @user.achievements.where(kind: 'login_streak_7').count
  end

  test 'unlocks login_streak_30 on user_logged_in event when streak hits 30' do
    @user.update_columns(current_login_streak_days: 30, longest_login_streak_days: 30, last_login_on: Date.current)

    CheckAchievementsJob.perform_now(event: 'user_logged_in', user_id: @user.id)
    assert_equal 1, @user.achievements.where(kind: 'login_streak_7').count
    assert_equal 1, @user.achievements.where(kind: 'login_streak_30').count
  end

  test 'skips login_streak achievements when below threshold' do
    @user.update_columns(current_login_streak_days: 5, longest_login_streak_days: 5, last_login_on: Date.current)

    CheckAchievementsJob.perform_now(event: 'user_logged_in', user_id: @user.id)
    assert_equal 0, @user.achievements.where(kind: 'login_streak_7').count
  end

  test 'silently returns when user has been deleted' do
    assert_nothing_raised do
      CheckAchievementsJob.perform_now(event: 'plant_created', user_id: 999_999)
    end
  end

  test 'a height earns the first measurement and not the first new leaf' do
    check(measure(height_cm: 42.5))

    milestone = @plant.achievements.sole
    assert_equal ['first_measurement', @user], [milestone.kind, milestone.user]
    assert_equal ["First measurement of #{@plant.nickname}", '📏'], [milestone.label, milestone.emoji]
  end

  test 'a first entry with a new leaf earns both' do
    check(measure(new_leaves: 1))

    assert_equal %w[first_measurement first_new_leaf], earned_kinds
    leaf = @plant.achievements.find_by!(kind: 'first_new_leaf')
    assert_equal ["#{@plant.nickname}'s first new leaf", '🍃'], [leaf.label, leaf.emoji]
  end

  test 'a new leaf on a later entry, or added by an edit, earns only the leaf' do
    entry = measure(height_cm: 42.5)
    check(entry)

    assert_difference -> { Achievement.count }, 1 do
      entry.update!(new_leaves: 2)
      check(entry)
      check(measure(new_leaves: 1))
    end
    assert_equal %w[first_measurement first_new_leaf], earned_kinds
  end

  test 'a milestone stays when its entry is cleared or deleted, and is not earned again' do
    entry = measure(height_cm: 42.5, new_leaves: 1)
    check(entry)
    earned = @plant.achievements.order(:id).to_a

    entry.update!(new_leaves: nil)
    check(entry)
    entry.destroy!
    check(measure(height_cm: 43, new_leaves: 1))

    assert_equal earned, @plant.achievements.order(:id).to_a
  end

  test 'a milestone keeps the nickname the plant had' do
    check(measure(height_cm: 42.5))
    label = @plant.achievements.sole.label

    @plant.update!(nickname: 'Monty')
    check(measure(height_cm: 43))

    assert_equal label, @plant.achievements.sole.label
  end

  test 'each plant earns its own' do
    other_plant = @user.plants.where.not(id: @plant.id).first
    check(measure(height_cm: 42.5))
    assert_empty other_plant.achievements

    check(measure(plant: other_plant, height_cm: 10))

    assert_equal 'first_measurement', other_plant.achievements.sole.kind
    assert_equal 'first_measurement', @plant.achievements.sole.kind
  end

  test 'no other kind of entry earns a growth milestone' do
    (JournalEntry::KINDS - [JournalEntry::MEASUREMENT]).each do |kind|
      check(@user.journal_entries.create!(kind: kind, plant: @plant, body: 'A new leaf!'))
    end
    check(@user.journal_entries.create!(kind: 'note', body: 'Heating came on.'))

    assert_empty @user.achievements
  end

  test 'an entry or plant deleted before the check earns nothing' do
    entry = measure(height_cm: 42.5, new_leaves: 1)
    entry.destroy!
    check(entry)
    assert_empty @user.achievements

    entry = measure(height_cm: 42.5, new_leaves: 1)
    @plant.destroy!
    check(entry)
    assert_empty @user.achievements
  end

  test 'a plant deleted while its check runs leaves no milestone behind' do
    Plant.find(@plant.id).destroy!

    assert_nil Achievement.unlock!(user: @user, kind: 'first_measurement', source: @plant, metadata: { plant_nickname: 'Monty' })
    assert_empty @user.achievements
  end

  test 'the bell row is saved with its milestone and pushed after the commit' do
    unlock = -> { Achievement.unlock!(user: @user, kind: 'first_measurement', source: @plant, metadata: { plant_nickname: 'Monty' }) }

    assert_enqueued_jobs(1, only: Noticed::EventJob) do
      Achievement.transaction do
        assert_difference(-> { @user.notifications.count }, 1, &unlock)
        assert_no_enqueued_jobs(only: Noticed::EventJob)
      end
    end
  end

  test 'two checks at the same moment earn one milestone and tell the person once' do
    first = measure(height_cm: 42.5)
    second = measure(height_cm: 43)
    other_check = -> { check(first) }

    assert_difference -> { @user.notifications.count }, 1 do
      with_check_landing_before_lock(other_check) { check(second) }
    end

    assert_equal 'first_measurement', @plant.achievements.sole.kind
  end

  private def measure(plant: @plant, **)
    @user.journal_entries.create!(kind: JournalEntry::MEASUREMENT, plant: plant, **)
  end

  private def check(entry)
    perform_enqueued_jobs(except: CheckAchievementsJob) do
      CheckAchievementsJob.perform_now(
        event: 'journal_entry_saved', user_id: @user.id, source_type: 'JournalEntry', source_id: entry.id
      )
    end
  end

  private def earned_kinds
    @plant.achievements.order(:kind).pluck(:kind)
  end

  # Runs the other check after this one has read what is already earned and
  # before it locks the plant, the gap the lock leaves.
  private def with_check_landing_before_lock(other_check)
    Achievement.define_singleton_method(:transaction) do |**options, &block|
      singleton_class.remove_method(:transaction)
      other_check.call
      super(**options, &block)
    end
    yield
  end
end
