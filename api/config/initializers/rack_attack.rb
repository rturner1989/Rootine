# frozen_string_literal: true

Rack::Attack.cache.store = Rails.cache

# On in production, off everywhere else. The throttling tests switch it on
# around the block they care about, so the rest of the suite doesn't have to
# count requests to stay under the limit — and the Playwright run signs up
# dozens of users from a single address, which would trip the registration
# limit and fail the run rather than the app.
#
# Set RACK_ATTACK_ENABLED=true to exercise throttling locally.
Rack::Attack.enabled = ActiveModel::Type::Boolean.new.cast(
  ENV.fetch('RACK_ATTACK_ENABLED', Rails.env.production?)
)

# The request as the controller will read it, whatever carried its parameters: a
# JSON body, a form body or the query string. Reading them any other way here
# leaves a request shape that signs in without being counted.
#
# Nil when Rails can't read it. Rails has many errors for that, and one that
# escaped would skip the address limits below. The controller parses the same
# way, so it hits the same error and refuses the request.
readable_request = ->(req) do
  request = ActionDispatch::Request.new(req.env)
  request.parameters
  request
rescue StandardError
  nil
end

controller_params = ->(req) { readable_request.call(req)&.parameters || {} }

# Rails wraps a bare JSON body ({ "email": … }) under the controller's name, so
# an email outside its usual key signs in just as well. It wraps the body alone,
# so an email in the query string beside it is a decoy.
read_email = ->(req, key) do
  request = readable_request.call(req)
  next unless request

  fields = request.parameters.fetch(key) { request.request_parameters }
  email = fields['email'] if fields.is_a?(Hash)
  next unless email.is_a?(String)

  User.normalize_value_for(:email, email).presence
end

# ActionDispatch::RemoteIp resolves the client address ahead of this
# middleware and honours config.action_dispatch.trusted_proxies; req.ip
# only knows Rack's own proxy rules. Behind a load balancer that gap is
# every user sharing the proxy's address, so one attacker trips a throttle
# that locks out everyone.
client_ip = ->(req) { (req.env['action_dispatch.remote_ip'] || req.ip).to_s }

# Login is the online password-guessing surface. Keyed on email so an
# attacker working one account is stopped even when spread across hosts,
# and separately on IP so one host can't spray many accounts.
#
# The email limit stays loose enough to absorb a real person mistyping a
# few times — this exists to make guessing impractical, not to lock people
# out of their own account.
Rack::Attack.throttle('logins/email', limit: 10, period: 15.minutes) do |req|
  next unless req.post? && req.path == '/api/v1/session'

  read_email.call(req, 'session')
end

# Looser than the per-email limit: offices, universities and mobile
# networks put many legitimate users behind one address.
Rack::Attack.throttle('logins/ip', limit: 30, period: 15.minutes) do |req|
  client_ip.call(req) if req.post? && req.path == '/api/v1/session'
end

Rack::Attack.throttle('registrations/ip', limit: 10, period: 1.hour) do |req|
  client_ip.call(req) if req.post? && req.path == '/api/v1/registration'
end

Rack::Attack.throttle('password_resets/ip', limit: 10, period: 1.hour) do |req|
  client_ip.call(req) if req.post? && req.path == '/api/v1/password_resets'
end

Rack::Attack.throttle('password_resets/email', limit: 3, period: 1.hour) do |req|
  next unless req.post? && req.path == '/api/v1/password_resets'

  read_email.call(req, 'password_reset')
end

# Guesses at the current password by someone holding a stolen session. Keyed on
# the account, not the token, which is replaced every 15 minutes. The three
# actions that ask share one count, and a save that carries no password never
# uses it up.
Rack::Attack.throttle('current_password/account', limit: 10, period: 15.minutes) do |req|
  next if req.get?
  next unless ['/api/v1/profile', '/api/v1/profile/password'].include?(req.path)
  next if controller_params.call(req)['current_password'].blank?

  JwtToken.user_id_from(req.env['HTTP_AUTHORIZATION'])
end

# Searches and perenual_id lookups can each spend a call from the shared
# Perenual quota (100/day across every user), so one client looping on
# them would starve everyone else for the rest of the day.
#
# A local search never calls Perenual, so it isn't counted. The path is matched
# exactly: a lookup ignores `scope` and still spends a call.
Rack::Attack.throttle('species_perenual/ip', limit: 30, period: 15.minutes) do |req|
  # Rails answers HEAD by running the GET action, Perenual call included.
  next unless (req.get? || req.head?) && req.path.start_with?('/api/v1/species')

  params = controller_params.call(req)
  next unless params['q'].present? || params['perenual_id'].present?
  next if req.path == '/api/v1/species' && params['scope'] == Species::LOCAL_SCOPE && params['perenual_id'].blank?

  client_ip.call(req)
end

# POST /api/v1/token is deliberately unthrottled. It fires on every app
# boot, so a limit low enough to matter would cut off anyone with a few
# tabs open — and there is nothing to guess: the refresh token is 32 bytes
# of SecureRandom, not a credential a human chose.

Rack::Attack.throttled_responder = ->(request) do
  retry_after = request.env['rack.attack.match_data']&.dig(:period)

  headers = { 'Content-Type' => 'application/json' }
  headers['Retry-After'] = retry_after.to_s if retry_after

  [429, headers, [{ error: 'Too many requests, please try again later.' }.to_json]]
end
