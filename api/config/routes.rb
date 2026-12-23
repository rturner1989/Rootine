# frozen_string_literal: true

Rails.application.routes.draw do
  require 'sidekiq/web'

  Sidekiq::Web.use(ActionDispatch::Cookies)
  Sidekiq::Web.use(ActionDispatch::Session::CookieStore, key: '_sidekiq_session')

  # The dashboard can retry, delete and enqueue jobs, so outside development
  # it only exists behind HTTP Basic, and only when both credentials are set.
  if Rails.env.development?
    mount Sidekiq::Web => '/sidekiq'
  elsif ENV['SIDEKIQ_WEB_USERNAME'].present? && ENV['SIDEKIQ_WEB_PASSWORD'].present?
    Sidekiq::Web.use(Rack::Auth::Basic, 'Sidekiq') do |username, password|
      # & rather than && so a wrong username still pays for the password compare.
      ActiveSupport::SecurityUtils.secure_compare(username, ENV.fetch('SIDEKIQ_WEB_USERNAME')) &
        ActiveSupport::SecurityUtils.secure_compare(password, ENV.fetch('SIDEKIQ_WEB_PASSWORD'))
    end
    mount Sidekiq::Web => '/sidekiq'
  end

  # Dev-only: browse outbound email at /letter_opener. Production swaps the
  # delivery method to real SMTP, which means this mount never runs there.
  mount LetterOpenerWeb::Engine, at: '/letter_opener' if Rails.env.development?

  # Mounted under /api/v1 so the refresh_token cookie (path-scoped to
  # /api/v1) reaches the cable upgrade request. Default /cable would not
  # receive the cookie and the connection would reject every client.
  mount ActionCable.server => '/api/v1/cable'

  # No .json paths: the client sends none, and a second path to each action is a
  # second path past its request limit.
  namespace :api, format: false do
    namespace :v1 do
      resource :registration, only: [:create]
      resource :session, only: [:create, :destroy]
      resource :token, only: [:create]

      resources :password_resets, only: [:create, :update]

      namespace :spaces do
        resources :presets, only: :index
      end
      resources :spaces, only: [:index, :show, :create, :update, :destroy] do
        scope module: :spaces do
          resource :archive, only: [:create, :destroy]
        end
      end
      resources :plants, only: [:index, :show, :create, :update, :destroy] do
        scope module: :plants do
          resources :care_logs, only: [:index, :create]
          resources :plant_photos, only: [:index, :create, :destroy]
        end
      end
      resources :species, only: [:index, :show] do
        # Not `scope module: :species`: an Api::V1::Species module would hide
        # the Species model from every controller in the namespace.
        resource :suitability, only: [:show], controller: 'species_suitability'
      end

      resources :rain_days, only: [:destroy]

      resource :dashboard, only: [:show], controller: 'dashboard'
      resource :weather, only: [:show], controller: 'weather'
      resources :achievements, only: [:index, :update]
      namespace :achievements do
        resource :unseen, only: [:show], controller: 'unseen'
      end

      resource :profile, only: [:show, :update, :destroy], controller: 'profiles' do
        scope module: :profile do
          resource :password, only: [:update]
          resource :avatar, only: [:update, :destroy]
        end
      end

      namespace :onboarding do
        resource :completion, only: :create
      end

      # Before `resources :notifications`, or PATCH /notifications/read_all
      # would route to update with id "read_all".
      namespace :notifications do
        resource :read_all, only: [:update], controller: 'read_all'
      end
      resources :notifications, only: [:index, :update]

      get 'journal', to: 'journal#index'
      namespace :journal do
        resource :calendar, only: [:show], controller: 'calendar'
        resources :entries, only: [:create, :update, :destroy]
      end
      resources :photos, only: [:index]
    end
  end

  get 'up' => 'rails/health#show', as: :rails_health_check
end
