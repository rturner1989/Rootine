# frozen_string_literal: true

# Gives a class the weather client, and lets its tests swap in a fake.
# Minitest 6 dropped Object#stub.
module WeatherClientAccess
  attr_writer :client_class

  def client_class
    @client_class ||= OpenMeteoClient
  end
end
