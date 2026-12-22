# frozen_string_literal: true

# Rack::Attack is disabled by default under test (see its initializer), so
# the throttle tests turn it on around the block they care about and clear
# the counter store either side — leaking counts between tests makes them
# order-dependent.
#
# The clock is frozen because Rack::Attack counts in fixed windows (10:00 to
# 10:15): a test running across the edge would start again from zero.
module Throttling
  def with_throttling
    Rack::Attack.cache.store.clear
    Rack::Attack.enabled = true
    freeze_time { yield }
  ensure
    Rack::Attack.enabled = false
    Rack::Attack.cache.store.clear
  end
end
