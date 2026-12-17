# frozen_string_literal: true

module RuboCop
  module Cop
    module Plantcare
      # Foreign keys never mass-assign: the controller looks the record up
      # through current_user and assigns the object. A `*_id` can still be
      # expected (so a key-only request isn't a 400), as long as the same
      # chain drops it with `.except`.
      #
      # Heuristic — a key that genuinely is safe to mass-assign can be allowed
      # with a `rubocop:disable` comment saying why.
      #
      #   # bad
      #   params.expect(plant: [:nickname, :space_id])
      #
      #   # good
      #   params.expect(plant: [:nickname, :space_id]).except(:space_id)
      class ForeignKeyInParams < Base
        MSG = '`:%<key>s` is mass-assigned. Look the record up and assign it, then `.except(:%<key>s)`.'
        RESTRICT_ON_SEND = [:expect, :permit].freeze

        def_node_matcher :params_receiver?, <<~PATTERN
          (send nil? :params)
        PATTERN

        def on_send(node)
          return unless params_receiver?(node.receiver)

          excepted = excepted_keys(node)
          foreign_keys(node).each do |key_node|
            next if excepted.include?(key_node.value)

            add_offense(key_node, message: format(MSG, key: key_node.value))
          end
        end

        private def foreign_keys(node)
          node.each_descendant(:sym).select { |sym| sym.value.to_s.end_with?('_id') && !hash_key?(sym) }
        end

        # `{ space_id: [...] }` names a nested hash, not a permitted scalar.
        private def hash_key?(sym)
          sym.parent&.pair_type? && sym.parent.key.equal?(sym)
        end

        private def excepted_keys(node)
          keys = []
          current = node
          while current.parent&.send_type? && current.parent.receiver.equal?(current)
            current = current.parent
            keys.concat(current.arguments.select(&:sym_type?).map(&:value)) if current.method?(:except)
          end
          keys
        end
      end
    end
  end
end
