# frozen_string_literal: true

class ApplicationNotifier < Noticed::Event
  deliver_by :action_cable do |config|
    config.channel = 'NotificationsChannel'
    config.stream = -> { recipient }
    config.message = -> { as_json }
  end

  # Stable string the client switches on. `CareDue::WaterNotifier` (or its
  # `::Notification` type) → `'care_due_water'`, `AchievementNotifier` →
  # `'achievement'`. Keeps client templates decoupled from Ruby class names
  # + namespaces.
  def self.kind_for(type)
    type.delete_suffix('::Notification').delete_suffix('Notifier').underscore.tr('/', '_')
  end

  notification_methods do
    def kind
      ApplicationNotifier.kind_for(event.type)
    end

    # Subclasses override these. Defaults so `as_json` doesn't have to
    # care which subclass it's serializing.
    def title
      raise NotImplementedError, "#{self.class.name} must define title"
    end

    def meta = nil
    def url = nil

    def as_json(_options = {})
      {
        id: id,
        kind: kind,
        title: title,
        meta: meta,
        url: url,
        params: params,
        read_at: read_at,
        created_at: created_at
      }
    end
  end
end
