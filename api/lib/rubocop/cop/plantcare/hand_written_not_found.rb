# frozen_string_literal: true

module RuboCop
  module Cop
    module Plantcare
      # "Not yours" is a scoped `find`: a miss raises RecordNotFound and
      # ApplicationController answers with the one 404, so another user's ids
      # look the same as missing ones.
      #
      # Only `find_by(id:)` on a scope is flagged. On a bare model it is a
      # lookup nobody owns (the signed-in user, a catalogue species), where a
      # miss can mean something other than a 404.
      #
      #   # bad
      #   @space = current_user.spaces.find_by(id: params[:id])
      #   render json: { error: 'Not found' }, status: :not_found unless @space
      #
      #   # good
      #   @space = current_user.spaces.find(params[:id])
      class HandWrittenNotFound < Base
        RESPONSE_MSG = 'Let `find` raise (or raise `ActiveRecord::RecordNotFound`) and ApplicationController answer the 404.'
        LOOKUP_MSG = 'Use `find` on the scope; ApplicationController answers a miss with the 404.'
        RESTRICT_ON_SEND = [:render, :head, :find_by].freeze

        def_node_matcher :not_found_response?, <<~PATTERN
          {
            (send nil? :render ... (hash <(pair (sym :status) {(sym :not_found) (int 404)}) ...>))
            (send nil? :head {(sym :not_found) (int 404)} ...)
          }
        PATTERN

        def_node_matcher :scoped_id_lookup?, <<~PATTERN
          (send !{nil? const} :find_by (hash <(pair (sym :id) _) ...>))
        PATTERN

        def on_send(node)
          add_offense(node, message: RESPONSE_MSG) if not_found_response?(node)
          add_offense(node.loc.selector, message: LOOKUP_MSG) if scoped_id_lookup?(node)
        end
      end
    end
  end
end
