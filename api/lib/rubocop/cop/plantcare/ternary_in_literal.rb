# frozen_string_literal: true

module RuboCop
  module Cop
    module Plantcare
      # A ternary tucked into a hash value or an array element hides a branch
      # among plain entries. Name the value on the line above, then use the name.
      # Parentheses and splats don't change that. A keyword argument is not a
      # literal, so `card(state: due ? :due : :scheduled)` is fine.
      #
      #   # bad
      #   { label: label, detail: temp ? "#{temp} degrees" : label }
      #
      #   # good
      #   detail = temp ? "#{temp} degrees" : label
      #   { label: label, detail: detail }
      class TernaryInLiteral < Base
        MSG = 'Name the ternary on the line above instead of nesting it in a hash or array.'

        def on_if(node)
          add_offense(node) if node.ternary? && literal_entry?(node)
        end

        private def literal_entry?(node)
          parent = node.parent
          parent = parent.parent while parent && transparent?(parent)
          parent = parent.parent if parent&.pair_type?
          return false unless parent

          parent.array_type? || (parent.hash_type? && parent.braces?)
        end

        private def transparent?(node)
          node.begin_type? || node.splat_type? || node.kwsplat_type?
        end
      end
    end
  end
end
