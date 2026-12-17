# frozen_string_literal: true

module RuboCop
  module Cop
    module Plantcare
      # Shared callbacks belong to the controller hierarchy: a controller that
      # needs to opt out of one inherits from a parent that never added it.
      #
      #   # bad
      #   skip_before_action :authenticate!
      #
      #   # good
      #   class TokensController < ApplicationController
      class NoSkipBeforeAction < Base
        MSG = 'Restructure the controller hierarchy instead of `%<method>s`.'
        RESTRICT_ON_SEND = [:skip_before_action, :skip_after_action, :skip_around_action].freeze

        def on_send(node)
          return if node.receiver

          add_offense(node.loc.selector, message: format(MSG, method: node.method_name))
        end
      end
    end
  end
end
