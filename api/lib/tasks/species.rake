# frozen_string_literal: true

namespace :species do
  desc 'Queue a copy of every species image not yet held in our storage'
  task copy_images: :environment do
    queued = Species.where.not(image_url: [nil, '']).with_attached_image.find_each.count do |species|
      next false unless species.image_copy_needed?

      CopySpeciesImageJob.perform_later(species.id)
      true
    end
    puts "Queued #{queued} species image #{'copy'.pluralize(queued)}."
  end
end
