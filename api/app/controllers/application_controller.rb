# frozen_string_literal: true

# Controller hierarchy (lib/rubocop/cop/plantcare forbids skip_before_action,
# so a controller that must not authenticate inherits from this class
# directly rather than opting out further down):
#
#   ApplicationController (cookies, Authenticatable, RecordNotFound → 404; no auth enforced)
#     ├── Api::V1::BaseController (authenticate! + daily login touch)
#     │   ├── every authenticated resource (Spaces, Plants, Species, Journal, Profiles, …)
#     │   ├── Spaces::ArchivesController, Profile::PasswordsController, … (nested, scope in their own before_action)
#     │   └── Plants::PlantScopedController (set_plant from params[:plant_id])
#     │       ├── CareLogsController
#     │       └── PlantPhotosController
#     │
#     ├── Api::V1::AuthController (token issuance + user JSON)
#     │   ├── RegistrationsController
#     │   └── SessionsController
#     │
#     ├── Api::V1::PasswordResetsController (emailed-token reset)
#     └── Api::V1::TokensController (refresh-cookie exchange)
#
class ApplicationController < ActionController::API
  include ActionController::Cookies
  include Authenticatable

  # The only place a 404 is written. Every `find` that misses lands here, so a
  # missing record and someone else's record stay indistinguishable.
  rescue_from ActiveRecord::RecordNotFound do
    render json: { error: 'Not found' }, status: :not_found
  end
end
