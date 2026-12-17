# frozen_string_literal: true

require 'test_helper'

# YAML keeps only the last of two identical keys, silently. Two branches that
# each add a `plant:` block under the same parent merge cleanly as text and
# then lose one block's messages, which surfaces as "Translation missing".
class LocaleFilesTest < ActiveSupport::TestCase
  Rails.root.glob('config/locales/**/*.yml').each do |path|
    test "#{path.relative_path_from(Rails.root)} has no duplicate keys" do
      duplicates = []
      collect_duplicates(Psych.parse_file(path.to_s).root, [], duplicates)

      assert_empty duplicates, "Duplicate keys: #{duplicates.join(', ')}"
    end
  end

  private def collect_duplicates(node, path, duplicates)
    return unless node.is_a?(Psych::Nodes::Mapping)

    seen = Set.new
    node.children.each_slice(2) do |key, value|
      duplicates << (path + [key.value]).join('.') unless seen.add?(key.value)
      collect_duplicates(value, path + [key.value], duplicates)
    end
  end
end
