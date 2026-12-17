# frozen_string_literal: true

module RuboCop
  module Cop
    module Plantcare
      # Controllers expose only the seven REST actions. Anything else is a
      # sign the resource wants extracting into its own nested controller.
      # Helpers are fine as long as they are private.
      #
      #   # bad
      #   def archive
      #
      #   # good — Spaces::ArchivesController#create
      #   def create
      class CrudControllerActions < Base
        MSG = 'Public controller method `%<method>s` is not a CRUD action. Extract a nested resource or make it private.'
        CRUD_ACTIONS = [:index, :show, :new, :create, :edit, :update, :destroy].freeze

        def on_class(node)
          return unless node.body

          public_scope = true
          statements(node.body).each do |statement|
            if access_modifier_keyword?(statement)
              public_scope = statement.method?(:public)
            elsif public_scope && statement.def_type? && !crud_action?(statement)
              add_offense(statement.loc.name, message: format(MSG, method: statement.method_name))
            end
          end
        end

        # Plain Ruby, not Array#exclude?: RuboCop runs without ActiveSupport.
        private def crud_action?(def_node)
          CRUD_ACTIONS.include?(def_node.method_name)
        end

        private def statements(body)
          body.begin_type? ? body.children : [body]
        end

        # Bare `private` / `protected` / `public`. The inline `private def x`
        # form wraps the def in a send, so it never reaches the def branch.
        private def access_modifier_keyword?(statement)
          statement.send_type? && statement.receiver.nil? && !statement.arguments? &&
            [:private, :protected, :public].include?(statement.method_name)
        end
      end
    end
  end
end
