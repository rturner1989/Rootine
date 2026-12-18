# frozen_string_literal: true

module RuboCop
  module Cop
    module Plantcare
      # Enforces the parts of the CLAUDE.md "Comments" rules a parser can see.
      # Whether a comment carries a real "why" stays a review call.
      #
      # A comment never sits between the entries of a multi-line hash, array
      # or argument list; one comment above the construct explains it:
      #
      #   # bad                          # good: mint is the default tone
      #   TONES = {                      TONES = {
      #     # mint is the default          mint: 'a',
      #     mint: 'a',                     coral: 'b',
      #     coral: 'b',                  }.freeze
      #   }.freeze
      #
      # Ticket ids and PR numbers belong in the commit or PR body, divider
      # lines of repeated characters let the file's shape show its sections,
      # and a to-do marker needs an owner, as in TODO(rob).
      class CommentStandards < Base
        MESSAGES = {
          inside_construct: 'Put one comment above the multi-line construct instead of between its entries.',
          ticket_reference: 'Ticket and PR references belong in the commit or PR body, not a comment.',
          banner: 'Drop the banner; let the file structure show the sections.',
          unowned_todo: 'Give the to-do an owner, as in TODO(name), or delete it.'
        }.freeze

        TICKET_REFERENCE = /\bTICKET-\d+\b|\bPR\s?#\d+\b/
        BANNER = /\A#\s*([-=*#~_])\1{2,}(?:\s*\z|.*\1{3}\s*\z)/
        UNOWNED_TODO = /\b(TODO|FIXME|XXX|HACK)\b(?!\()/
        DIRECTIVE = /\A#\s*(rubocop:|frozen_string_literal:|encoding:|typed:)/

        def on_new_investigation
          return unless processed_source.ast

          constructs = multi_line_constructs
          code_scopes = processed_source.ast.each_node(:block, :numblock, :def, :defs).to_a

          processed_source.comments.each do |comment|
            next if DIRECTIVE.match?(comment.text)

            check_text(comment)
            check_placement(comment, constructs, code_scopes)
          end
        end

        private def check_text(comment)
          add_offense(comment, message: MESSAGES[:ticket_reference]) if TICKET_REFERENCE.match?(comment.text)
          add_offense(comment, message: MESSAGES[:banner]) if BANNER.match?(comment.text)
          add_offense(comment, message: MESSAGES[:unowned_todo]) if UNOWNED_TODO.match?(comment.text)
        end

        private def check_placement(comment, constructs, code_scopes)
          construct = constructs.select { |node| encloses?(node, comment) }.min_by { |node| node.source_range.size }
          return unless construct
          return if code_scopes.any? { |scope| encloses?(construct, scope) && encloses?(scope, comment) }

          add_offense(comment, message: MESSAGES[:inside_construct])
        end

        private def multi_line_constructs
          processed_source.ast.each_node(:hash, :array, :send, :csend).select do |node|
            next false if node.single_line?
            next node.arguments? if node.call_type?

            true
          end
        end

        private def encloses?(outer, inner)
          range = inner.is_a?(RuboCop::AST::Node) ? inner.source_range : inner.loc.expression
          outer.source_range.begin_pos <= range.begin_pos && range.end_pos <= outer.source_range.end_pos
        end
      end
    end
  end
end
