# frozen_string_literal: true

require 'test_helper'

class JournalStreamTest < ActiveSupport::TestCase
  include ActionDispatch::TestProcess::FixtureFile
  include ActiveJob::TestHelper

  # Noon keeps every "N days ago" anchor and Date.current on the same
  # calendar day for the whole test, however close the run is to midnight.
  setup do
    travel_to Time.current.noon
    @john = users(:john)
    @jane = users(:jane)
    @sir = plants(:sir_plantalot)
    @spike = plants(:spike)
  end

  test 'returns entries from every source sorted by occurred_at desc' do
    create_photo(plant: @sir, taken_at: 1.day.ago)
    Achievement.unlock!(user: @john, kind: 'first_plant')
    @sir.update!(acquired_at: 30.days.ago.to_date)

    entries = stream.entries
    kinds = entries.pluck(:kind)

    assert_includes kinds, 'water'
    assert_includes kinds, 'photo'
    assert_includes kinds, 'achievement'
    assert_includes kinds, 'acquisition'

    timestamps = entries.pluck(:occurred_at)
    assert_equal timestamps.sort.reverse, timestamps
  end

  test 'scopes to the user — other users see none of these events' do
    Achievement.unlock!(user: @john, kind: 'first_plant')

    assert_empty stream(user: @jane).entries
  end

  test 'plant_ids filter narrows to those plants and hides user-scope achievements' do
    Achievement.unlock!(user: @john, kind: 'first_plant')
    Achievement.unlock!(
      user: @john,
      kind: 'plant_anniversary',
      source: @sir,
      metadata: { day_count: 30, plant_nickname: @sir.nickname }
    )

    entries = stream(plant_ids: [@sir.id]).entries
    plant_ids = entries.map { |entry| entry.dig(:plant, :id) }.compact.uniq
    achievements = entries.select { |entry| entry[:kind] == 'achievement' }

    assert_equal [@sir.id], plant_ids
    assert_equal 1, achievements.size
    assert_match(/Sir Plantalot/, achievements.first[:label].to_s)
  end

  test 'plant_ids filter accepts multiple plants' do
    @spike.care_logs.create!(care_type: 'watering', performed_at: 1.day.ago)

    entries = stream(plant_ids: [@sir.id, @spike.id]).entries
    plant_ids = entries.map { |entry| entry.dig(:plant, :id) }.compact.uniq

    assert_includes plant_ids, @sir.id
    assert_includes plant_ids, @spike.id
  end

  test 'kinds filter narrows to the requested subset' do
    create_photo(plant: @sir, taken_at: 1.day.ago)

    entries = stream(kinds: ['water']).entries

    assert_not_empty entries
    assert(entries.all? { |entry| entry[:kind] == 'water' })
  end

  test 'date_from caps the range to entries on or after the floor' do
    entries = stream(date_from: 5.days.ago.iso8601).entries

    assert(entries.all? { |entry| entry[:occurred_at] >= 5.days.ago - 1.second })
  end

  test 'date_to is inclusive of entries on the cap date' do
    # Afternoon on a fixed past day. With a start-of-day cap this 2pm
    # entry would be excluded; the end-of-day bump is what includes it.
    anchor = 5.days.ago.beginning_of_day + 14.hours
    @sir.care_logs.create!(care_type: 'watering', performed_at: anchor)

    entries = stream(date_to: anchor.to_date.iso8601).entries
    cap_day_entries = entries.select { |entry| entry[:occurred_at].to_date == anchor.to_date }

    assert cap_day_entries.any?, 'an afternoon entry on the cap date must be included (end-of-day, not midnight)'
  end

  test 'date_from accepts a YYYY-MM-DD date string' do
    floor = 2.days.ago.to_date.iso8601

    entries = stream(date_from: floor).entries

    assert(entries.all? { |entry| entry[:occurred_at] >= 2.days.ago.beginning_of_day })
  end

  test 'before cursor returns entries strictly older than the cursor' do
    cursor_at = 4.days.ago
    entries = stream(before: cursor_at.iso8601).entries

    assert(entries.all? { |entry| entry[:occurred_at] < cursor_at })
  end

  test 'next_cursor is the last entry occurred_at iso8601 when at the limit' do
    35.times do |i|
      @sir.care_logs.create!(care_type: 'watering', performed_at: (i + 30).days.ago)
    end
    paged = JournalStream.new(@john, limit: 5)

    assert_equal 5, paged.entries.size
    assert_equal paged.entries.last[:occurred_at].iso8601(3), paged.next_cursor
  end

  # An acquisition is a date, so it sits at midnight. A page that ends on a
  # later event the same day must still leave that midnight for the next page.
  test 'an acquisition on the same day as a page-ending event lands on the next page' do
    day = 5.days.ago.to_date
    @spike.update!(acquired_at: day)
    @spike.care_logs.create!(care_type: 'watering', performed_at: day.in_time_zone.change(hour: 10))
    first_page = stream(plant_ids: [@spike.id], kinds: %w[water acquisition], limit: 1)

    assert_equal ['water'], first_page.entries.pluck(:kind)

    next_page = stream(plant_ids: [@spike.id], kinds: %w[water acquisition], limit: 1, before: first_page.next_cursor)

    assert_equal ["acquisition-#{@spike.id}"], next_page.entries.pluck(:id)
  end

  test 'an acquisition that ends a page is not repeated on the next' do
    day = 5.days.ago.to_date
    @spike.update!(acquired_at: day)
    @spike.care_logs.create!(care_type: 'watering', performed_at: day.in_time_zone.change(hour: 10))
    ids = []
    cursor = nil
    loop do
      page = stream(plant_ids: [@spike.id], kinds: %w[water acquisition], limit: 2, before: cursor)
      ids.concat(page.entries.pluck(:id))
      cursor = page.next_cursor
      break if cursor.nil?
    end

    assert_equal ids.uniq, ids
    assert_includes ids, "acquisition-#{@spike.id}"
  end

  test 'next_cursor is nil when fewer than the limit' do
    assert_nil stream.next_cursor
  end

  test 'limit clamps to MAX_LIMIT' do
    paged = JournalStream.new(@john, limit: 9_999)

    assert_equal JournalStream::MAX_LIMIT, paged.limit
  end

  test 'summary counts entries and distinct plants across the filtered set' do
    create_photo(plant: @sir, taken_at: 1.day.ago)
    create_photo(plant: @sir, taken_at: 2.days.ago)
    create_photo(plant: @spike, taken_at: 3.days.ago)

    summary = stream(kinds: ['photo']).summary

    assert_equal 3, summary[:entry_count]
    assert_equal 2, summary[:plant_count]
  end

  test 'summary respects the date filter' do
    create_photo(plant: @sir, taken_at: 1.day.ago)
    create_photo(plant: @sir, taken_at: 20.days.ago)

    summary = stream(kinds: ['photo'], date_from: 5.days.ago.to_date.iso8601).summary

    assert_equal 1, summary[:entry_count]
    assert_equal 1, summary[:plant_count]
  end

  test 'summary is a full total — the before cursor does not narrow it' do
    create_photo(plant: @sir, taken_at: 1.day.ago)
    create_photo(plant: @sir, taken_at: 10.days.ago)

    summary = stream(kinds: ['photo'], before: 5.days.ago.iso8601).summary

    assert_equal 2, summary[:entry_count]
  end

  test 'summary kind_counts splits water/feed and counts each kind' do
    # @spike has no care fixtures (sir_plantalot does) — keep counts exact.
    @spike.care_logs.create!(care_type: 'watering', performed_at: 1.day.ago)
    @spike.care_logs.create!(care_type: 'watering', performed_at: 2.days.ago)
    @spike.care_logs.create!(care_type: 'feeding', performed_at: 3.days.ago)
    create_photo(plant: @spike, taken_at: 1.day.ago)

    counts = stream(plant_ids: [@spike.id], kinds: %w[water feed photo]).summary[:kind_counts]

    assert_equal 2, counts[:water]
    assert_equal 1, counts[:feed]
    assert_equal 1, counts[:photo]
    assert_equal 0, counts[:achievement]
  end

  test 'summary kind_counts has a key per kind, zero for the ones with nothing to show' do
    summary = stream.summary
    counts = summary[:kind_counts]

    assert_equal JournalStream::KINDS, counts.keys.map(&:to_s)
    assert_equal 13, counts.size
    assert_equal [0], counts.values_at(:note, :measurement, :problem, :repotted, :cutting, :pruned, :treated).uniq
    assert_equal summary[:entry_count], counts.values.sum
    assert_operator counts[:water], :>, 0
  end

  test 'filtering to a kind with nothing to show finds nothing, not everything' do
    [*JournalEntry::KINDS, JournalStream::RAIN].each do |kind|
      filtered = stream(kinds: [kind])

      assert_empty filtered.entries, kind
      assert_empty filtered.calendar_events, kind
      assert_equal 0, filtered.summary[:entry_count], kind
    end
  end

  test 'filtering to an empty kind and one with rows returns the one with rows' do
    assert_equal ['water'], stream(kinds: %w[water note]).entries.pluck(:kind).uniq
  end

  test 'care rows carry their narration, or nil' do
    @spike.care_logs.create!(care_type: 'watering', performed_at: 1.day.ago, narration: 'Unmoved.')
    @spike.care_logs.create!(care_type: 'feeding', performed_at: 2.days.ago)

    entries = stream(plant_ids: [@spike.id], kinds: %w[water feed]).entries

    assert_equal([['water', 'Unmoved.'], ['feed', nil]], entries.map { |entry| entry.values_at(:kind, :narration) })
  end

  test 'summary top_plants ranks plants by entry count, highest first' do
    create_photo(plant: @sir, taken_at: 1.day.ago)
    create_photo(plant: @sir, taken_at: 2.days.ago)
    create_photo(plant: @spike, taken_at: 1.day.ago)

    top = stream(kinds: ['photo']).summary[:top_plants]

    assert_equal([@sir.id, @spike.id], top.pluck(:id))
    assert_equal([2, 1], top.pluck(:count))
    assert_equal @sir.nickname, top.first[:nickname]
  end

  test 'summary streak reflects the user care streak (global, not filter-scoped)' do
    @john.update!(current_care_streak_days: 5, last_care_logged_on: Date.current)

    assert_equal 5, stream.summary.dig(:streak, :days)
  end

  test 'calendar_events returns compact occurred_at + kind pairs from every source' do
    @spike.care_logs.create!(care_type: 'watering', performed_at: 1.day.ago)
    @spike.care_logs.create!(care_type: 'feeding', performed_at: 2.days.ago)
    create_photo(plant: @spike, taken_at: 1.day.ago)
    @spike.update!(acquired_at: 3.days.ago.to_date)
    Achievement.unlock!(user: @john, kind: 'first_plant')

    events = stream.calendar_events

    assert(events.all? { |event| event.key?(:occurred_at) && event.key?(:kind) })
    assert(events.none? { |event| event.key?(:plant) || event.key?(:notes) }, 'payload stays compact')
    kinds = events.pluck(:kind)
    assert_includes kinds, 'water'
    assert_includes kinds, 'feed'
    assert_includes kinds, 'photo'
    assert_includes kinds, 'acquisition'
    assert_includes kinds, 'achievement'
  end

  test 'calendar_events is unpaginated — returns more than the 30-entry page cap' do
    40.times { |i| @spike.care_logs.create!(care_type: 'watering', performed_at: (i + 1).days.ago) }

    assert_operator stream(plant_ids: [@spike.id], kinds: ['water']).calendar_events.size, :>=, 40
  end

  test 'calendar_events honours the plant and kind filters' do
    @spike.care_logs.create!(care_type: 'watering', performed_at: 1.day.ago)
    create_photo(plant: @spike, taken_at: 1.day.ago)

    events = stream(plant_ids: [@spike.id], kinds: ['water']).calendar_events

    assert_not_empty events
    assert(events.all? { |event| event[:kind] == 'water' })
  end

  test 'calendar_events stays within the date window' do
    @spike.care_logs.create!(care_type: 'watering', performed_at: 2.days.ago)
    @spike.care_logs.create!(care_type: 'watering', performed_at: 40.days.ago)

    events = stream(
      plant_ids: [@spike.id],
      kinds: ['water'],
      date_from: 7.days.ago.to_date.iso8601,
      date_to: Date.current.iso8601
    ).calendar_events

    assert_equal 1, events.size
    assert_operator events.first[:occurred_at], :>=, 7.days.ago.beginning_of_day
  end

  test 'a rainy day is one row that lists its plants' do
    rain_day = record_rain

    entry = rosas_stream.entries.sole

    assert_equal(
      { id: "rain-#{rain_day.id}", rain_day_id: rain_day.id, kind: 'rain', occurred_at: 1.day.ago, plant: nil, rainfall_mm: 6.8 },
      entry.except(:plants)
    )
    assert_equal rosas_plants.map(&:id), entry[:plants].pluck(:id)
    assert_equal(
      { id: plants(:olive).id, nickname: 'Olive',
        species: { id: species(:snake_plant).id, common_name: 'Snake Plant', personality: 'chill' } },
      entry[:plants].find { |plant| plant[:id] == plants(:olive).id }
    )
  end

  test 'rain counts as one rainy day, and never as watering or plant activity' do
    record_rain
    plants(:olive).care_logs.create!(care_type: 'watering', performed_at: 2.days.ago)

    summary = rosas_stream.summary

    assert_equal [2, 1, 1], [summary[:entry_count], *summary[:kind_counts].values_at(:water, :rain)]
    assert_equal 1, summary[:plant_count]
    assert_equal([[plants(:olive).id, 1]], summary[:top_plants].map { |plant| plant.values_at(:id, :count) })
    assert_equal([{ occurred_at: 2.days.ago, kind: 'water' }, { occurred_at: 1.day.ago, kind: 'rain' }], rosas_stream.calendar_events)
  end

  test 'filtered to plants, a rainy day lists only those, and goes when it watered none of them' do
    record_rain
    dry_plant = spaces(:rosas_patio).plants.create!(nickname: 'New', species: species(:snake_plant))

    filtered = rosas_stream(plant_ids: [plants(:olive).id, dry_plant.id])
    assert_equal [plants(:olive).id], filtered.entries.sole[:plants].pluck(:id)
    assert_equal 1, filtered.summary[:kind_counts][:rain]

    assert_nothing_listed rosas_stream(plant_ids: [dry_plant.id])
  end

  test 'filtering to waterings leaves rain out, and filtering to rain leaves waterings out' do
    record_rain
    plants(:olive).care_logs.create!(care_type: 'watering', performed_at: 2.days.ago)

    { 'water' => 2.days.ago, 'rain' => 1.day.ago }.each do |kind, occurred_at|
      filtered = rosas_stream(kinds: [kind])
      assert_equal([[kind, occurred_at]], filtered.entries.map { |entry| entry.values_at(:kind, :occurred_at) })
      assert_equal [{ occurred_at: occurred_at, kind: kind }], filtered.calendar_events
      assert_equal 1, filtered.summary[:entry_count]
    end
  end

  test 'a rainy day drops a deleted plant, and goes with its last one' do
    record_rain

    plants(:olive).destroy!
    assert_equal [plants(:basil).id], rosas_stream.entries.sole[:plants].pluck(:id)

    plants(:basil).destroy!
    assert_nothing_listed rosas_stream
  end

  test 'an undone rainy day is not listed' do
    record_rain.dismiss!

    assert_nothing_listed rosas_stream
  end

  test 'a rainy day follows the cursor and the date range' do
    record_rain

    assert_empty rosas_stream(before: 1.day.ago.iso8601(3)).entries
    assert_equal 1, rosas_stream(before: Time.current.iso8601(3)).entries.size
    assert_nothing_listed rosas_stream(date_from: Date.current.iso8601)
  end

  test 'entry ids are prefixed with the kind' do
    @sir.update!(acquired_at: 30.days.ago.to_date)
    create_photo(plant: @sir, taken_at: 1.day.ago)
    Achievement.unlock!(user: @john, kind: 'first_plant')

    stream.entries.each do |entry|
      assert_match(/\A#{Regexp.escape(entry[:kind])}-\d+\z/, entry[:id])
    end
  end

  test 'every written kind appears as a row, a count, a calendar event and plant activity' do
    JournalEntry::KINDS.each { |kind| write_entry(kind) }

    written = stream(plant_ids: [@spike.id], kinds: JournalEntry::KINDS)
    summary = written.summary

    assert_equal JournalEntry::KINDS.sort, written.entries.pluck(:kind).sort
    assert_equal JournalEntry::KINDS.sort, written.calendar_events.pluck(:kind).sort
    assert_equal [1], summary[:kind_counts].values_at(*JournalEntry::KINDS.map(&:to_sym)).uniq
    assert_equal 7, summary[:entry_count]
    assert_equal 1, summary[:plant_count]
    assert_equal([[@spike.id, 7]], summary[:top_plants].map { |plant| plant.values_at(:id, :count) })
  end

  test 'a written row is the entry as the API returns it' do
    entry = write_entry('measurement', body: 'Taller.', image: fixture_image)

    row = stream(kinds: ['measurement']).entries.sole

    assert_equal entry.reload.as_json, row
    assert_equal entry.plant_photo.id, row[:photo_id]
    assert_equal entry.created_at, row[:occurred_at]
  end

  test 'filtering to one written kind leaves the others out' do
    write_entry('note')
    write_entry('problem')

    problems = stream(kinds: ['problem'])

    assert_equal ['problem'], problems.entries.pluck(:kind)
    assert_equal ['problem'], problems.calendar_events.pluck(:kind)
    assert_equal 1, problems.summary[:entry_count]
  end

  test 'a whole-house note shows unfiltered, and is hidden and uncounted when filtered to plants' do
    @john.journal_entries.create!(kind: 'note', body: 'Heating came on.')

    everything = stream(kinds: ['note'])
    assert_nil everything.entries.sole[:plant]
    assert_equal 1, everything.calendar_events.size
    assert_equal 1, everything.summary[:entry_count]
    assert_equal 0, everything.summary[:plant_count]
    assert_empty everything.summary[:top_plants]

    filtered = stream(kinds: ['note'], plant_ids: [@spike.id])
    assert_empty filtered.entries
    assert_empty filtered.calendar_events
    assert_equal 0, filtered.summary[:entry_count]
  end

  test 'an entry with a photo is one row, one count and one event, and the Photos tab still shows it' do
    entry = write_entry('problem', image: fixture_image)

    feed = stream(plant_ids: [@spike.id])
    counts = feed.summary[:kind_counts]

    assert_equal ["entry-#{entry.id}"], feed.entries.pluck(:id)
    assert_equal ['problem'], feed.calendar_events.pluck(:kind)
    assert_equal [1, 0], counts.values_at(:problem, :photo)
    assert_equal 1, feed.summary[:entry_count]
    assert_equal([1], feed.summary[:top_plants].pluck(:count))
    assert_empty stream(plant_ids: [@spike.id], kinds: ['photo']).entries
    assert_equal [entry.plant_photo.id], PhotoFeed.new(@john, plant_ids: [@spike.id]).photos.pluck(:id)
  end

  test 'the date range applies to written entries' do
    travel_to(10.days.ago) { write_entry('repotted') }
    recent = write_entry('repotted')

    feed = stream(kinds: ['repotted'], date_from: 5.days.ago.to_date.iso8601)

    assert_equal ["entry-#{recent.id}"], feed.entries.pluck(:id)
    assert_equal 1, feed.calendar_events.size
  end

  test 'paging through a feed with written entries returns each row once' do
    8.times do |index|
      travel_to((index + 1).hours.ago) do
        write_entry(JournalEntry::KINDS[index % 7], image: (fixture_image if index.even?))
        create_photo(plant: @spike) if index.odd?
      end
    end
    ids = []
    cursor = nil
    loop do
      page = stream(limit: 3, before: cursor)
      ids.concat(page.entries.pluck(:id))
      cursor = page.next_cursor
      break if cursor.nil?
    end

    assert_equal ids.uniq, ids
    assert_equal stream(limit: 100).entries.pluck(:id), ids
    assert_equal 8, ids.grep(/\Aentry-/).size
  end

  test 'more written entries cost no more queries' do
    write_entry('problem', image: fixture_image)
    few = count_queries { stream.entries }
    travel_to(1.hour.ago) do
      [@sir, @spike, plants(:wilty)].each { |plant| write_entry('problem', plant: plant, image: fixture_image) }
    end

    many = count_queries { stream.entries }

    assert_equal 4, stream(kinds: ['problem']).entries.size
    assert_equal few, many
  end

  private def write_entry(kind, plant: @spike, **)
    required = { 'note' => { body: 'Heating came on.' }, 'measurement' => { height_cm: 42.5 } }.fetch(kind, {})
    @john.journal_entries.create!(kind: kind, plant: plant, **required, **)
  end

  private def fixture_image
    fixture_file_upload('test_plant.jpg', 'image/jpeg')
  end

  private def count_queries(&)
    count = 0
    counter = ->(event) { count += 1 unless event.payload[:name] == 'SCHEMA' }
    ActiveSupport::Notifications.subscribed(counter, 'sql.active_record') { ActiveRecord::Base.uncached(&) }
    count
  end

  private def stream(user: @john, **)
    JournalStream.new(user, **)
  end

  private def rosas_stream(**)
    stream(user: users(:rosa), **)
  end

  private def rosas_plants
    [plants(:olive), plants(:basil)].sort_by(&:id)
  end

  private def record_rain
    RainDay.record(user: users(:rosa), fell_on: Date.yesterday, rainfall_mm: 6.8, occurred_at: 1.day.ago)
  end

  private def assert_nothing_listed(stream)
    assert_empty stream.entries
    assert_empty stream.calendar_events
    assert_equal 0, stream.summary[:entry_count]
  end

  private def create_photo(plant:, **attrs)
    plant.plant_photos.create!(
      image: fixture_file_upload('test_plant.jpg', 'image/jpeg'),
      **attrs
    )
  end
end
