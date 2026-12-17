# frozen_string_literal: true

module RuboCop
  module Cop
    module Plantcare
      # A second `before_action` naming the same method silently replaces the
      # first, so its `only:` / `if:` options are lost. Combine them into one
      # declaration.
      #
      #   # bad
      #   before_action :set_space, only: [:show]
      #   before_action :set_space, only: [:update], if: :moving?
      #
      #   # good
      #   before_action :set_space, only: [:show, :update], if: :needs_space?
      class DuplicateBeforeAction < Base
        MSG = '`before_action :%<callback>s` is already declared in this class; the second one replaces the first.'

        def on_class(node)
          seen = Set.new

          class_body_statements(node).each do |statement|
            next unless statement.send_type? && statement.receiver.nil? && statement.method?(:before_action)

            statement.arguments.select(&:sym_type?).each do |callback|
              add_offense(callback, message: format(MSG, callback: callback.value)) unless seen.add?(callback.value)
            end
          end
        end

        private def class_body_statements(node)
          return [] unless node.body

          node.body.begin_type? ? node.body.children : [node.body]
        end
      end
    end
  end
end
