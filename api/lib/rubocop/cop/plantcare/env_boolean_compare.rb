# frozen_string_literal: true

module RuboCop
  module Cop
    module Plantcare
      # Comparing an env var to a string silently rejects `1`, `on` and `t`.
      # Cast it the way Rails casts boolean params.
      #
      #   # bad
      #   ENV['FORCE_SSL'] == 'true'
      #
      #   # good
      #   ActiveModel::Type::Boolean.new.cast(ENV.fetch('FORCE_SSL', false))
      class EnvBooleanCompare < Base
        MSG = 'Cast env flags with `ActiveModel::Type::Boolean.new.cast(ENV.fetch(...))` instead of comparing to a string.'
        RESTRICT_ON_SEND = [:==, :!=].freeze
        BOOLEAN_STRINGS = %w[true false 1 0 yes no on off t f].freeze

        def_node_matcher :env_read?, <<~PATTERN
          (send (const {nil? cbase} :ENV) {:[] :fetch} ...)
        PATTERN

        def on_send(node)
          left = node.receiver
          right = node.first_argument
          return unless left && right

          add_offense(node) if env_vs_boolean_string?(left, right) || env_vs_boolean_string?(right, left)
        end

        private def env_vs_boolean_string?(env_side, string_side)
          env_read?(env_side) && string_side.str_type? && BOOLEAN_STRINGS.include?(string_side.value.downcase)
        end
      end
    end
  end
end
