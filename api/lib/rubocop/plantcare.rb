# frozen_string_literal: true

# Project cops, loaded by .rubocop.yml. Kept out of Zeitwerk (see
# config/application.rb): RuboCop is a development gem, so production
# eager loading must never reach these files.
require 'rubocop'

require_relative 'cop/plantcare/no_skip_before_action'
require_relative 'cop/plantcare/duplicate_before_action'
require_relative 'cop/plantcare/crud_controller_actions'
require_relative 'cop/plantcare/env_boolean_compare'
require_relative 'cop/plantcare/locale_validation_message'
require_relative 'cop/plantcare/foreign_key_in_params'
require_relative 'cop/plantcare/comment_standards'
require_relative 'cop/plantcare/hand_written_not_found'
require_relative 'cop/plantcare/ternary_in_literal'
