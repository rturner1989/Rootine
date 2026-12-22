# frozen_string_literal: true

# With no key the client answers empty and never leaves the machine.
module PerenualKey
  def without_perenual_key
    key = ENV.delete('PERENUAL_API_KEY')
    yield
  ensure
    ENV['PERENUAL_API_KEY'] = key
  end
end
