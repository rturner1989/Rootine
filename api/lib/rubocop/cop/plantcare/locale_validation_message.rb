# frozen_string_literal: true

module RuboCop
  module Cop
    module Plantcare
      # Validation messages live in config/locales/en.yml as symbols, with
      # values passed as interpolation arguments. Complements
      # Rails/I18nLocaleTexts, which only sees plain strings in `validates`.
      #
      #   # bad
      #   errors.add(:image, "must be smaller than #{max}MB")
      #   validates :name, length: { message: "is over #{MAX}" }
      #
      #   # good
      #   errors.add(:image, :image_too_large, max_megabytes: max)
      class LocaleValidationMessage < Base
        MSG = 'Use a locale symbol for validation messages, passing values as interpolation options.'
        RESTRICT_ON_SEND = [:add, :validates, :validate, :validates_with].freeze

        def_node_matcher :errors_add?, <<~PATTERN
          (send (send _ :errors) :add _ ...)
        PATTERN

        def_node_search :message_pairs, <<~PATTERN
          (pair (sym :message) ${str dstr})
        PATTERN

        def on_send(node)
          if node.method?(:add)
            check_errors_add(node) if errors_add?(node)
          else
            message_pairs(node) { |message| add_offense(message) if message.dstr_type? }
          end
        end

        private def check_errors_add(node)
          positional = node.arguments[1]
          add_offense(positional) if positional && (positional.str_type? || positional.dstr_type?)

          message_pairs(node) { |message| add_offense(message) }
        end
      end
    end
  end
end
