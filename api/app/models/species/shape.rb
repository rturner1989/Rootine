# frozen_string_literal: true

# Which of Species::SHAPES a species' plants are drawn in, worked out from its
# name. Worked out rather than stored because a refresh replaces every stored
# attribute, and a correction here then reaches every species at once.
#
# The first rule that matches decides:
#
#   1  first two words of the scientific name   a genus that spans two shapes
#   2  first word, the genus
#   3  Perenual's type, when it names a form
#   4  the family
#
# Genus comes before type because "Broadleaf evergreen" alone covers a ponytail
# palm, a croton and a weeping fig.
class Species::Shape
  EXCEPTIONS = {
    'dracaena angolensis' => 'strappy',
    'dracaena masoniana' => 'strappy',
    'dracaena trifasciata' => 'strappy',
    'euphorbia ingens' => 'cactus',
    'euphorbia trigona' => 'cactus',
    'ficus pumila' => 'trailing',
    'philodendron hederaceum' => 'trailing',
    'philodendron scandens' => 'trailing',
    'plectranthus scutellarioides' => 'bushy',
    'senecio macroglossus' => 'trailing',
    'senecio radicans' => 'trailing',
    'senecio rowleyanus' => 'trailing',
    'tradescantia andersoniana' => 'strappy'
  }.freeze

  # Every genus in Perenual's indoor catalogue on 23 December 2026. Cactaceae is
  # a family, here because the seeded "Cactus" has it as its scientific name.
  GENERA = {
    'leafy' => %w[
      aglaonema alocasia anthurium aphelandra caladium calathea codiaeum dieffenbachia eucharis goeppertia lilium
      ludisia maranta medinilla monstera philodendron spathiphyllum stromanthe tacca zamioculcas
    ],
    'trailing' => %w[
      aeschynanthus asarina ceropegia clerodendrum columnea cymbalaria epipremnum episcia glechoma hatiora hedera
      hemigraphis hoya hydrocotyle ipomoea jasminum passiflora pellionia plectranthus schlumbergera scindapsus
      sutera syngonium tradescantia
    ],
    'rosette' => %w[aechmea aeonium aloe cryptanthus dionaea guzmania neoregelia vriesea],
    'strappy' => %w[
      allium aspidistra calanthe cattleya chlorophytum clivia cymbidium cyperus dendrobium hippeastrum hyacinthus
      iris ledebouria oncidium paphiopedilum phaius phalaenopsis phragmipedium pleioblastus sansevieria tulipa
      zygopetalum
    ],
    'tree' => %w[
      adenium beaucarnea chamaedorea citrofortunella citrus crassula cycas dracaena dypsis ficus osmanthus pachira
      plerandra polyscias radermachera ravenea rhapis schefflera terminalia yucca zamia
    ],
    'fern' => %w[
      adiantum asparagus asplenium athyrium cyrtomium davallia nephrolepis pellaea platycerium pteris
    ],
    'cactus' => %w[cactaceae],
    'bushy' => %w[
      abutilon acalypha achimenes alternanthera aucuba begonia bertolonia buxus capsicum chrysanthemum crossandra
      cuphea cyclamen euphorbia exacum fittonia gardenia geranium gynura heuchera hypoestes impatiens justicia
      kalanchoe lavandula lobelia mirabilis muehlenbeckia nepeta ocimum oxalis pelargonium peperomia pericallis
      pilea primula rosa saintpaulia sarcococca senecio serissa sinningia solanum soleirolia streptocarpus
      tiarella tolmiea torenia veronica
    ]
  }.freeze

  TYPES = {
    'cactus' => 'cactus',
    'fern' => 'fern',
    'orchid' => 'strappy',
    'palm or cycad' => 'tree',
    'vine' => 'trailing'
  }.freeze

  FAMILIES = {
    'leafy' => %w[araceae marantaceae],
    'rosette' => %w[bromeliaceae],
    'strappy' => %w[orchidaceae],
    'tree' => %w[arecaceae cycadaceae zamiaceae],
    'fern' => %w[
      aspleniaceae athyriaceae davalliaceae dryopteridaceae nephrolepidaceae polypodiaceae pteridaceae
    ],
    'cactus' => %w[cactaceae]
  }.freeze

  SHAPE_BY_GENUS = GENERA.flat_map { |shape, genera| genera.map { |genus| [genus, shape] } }.to_h.freeze
  SHAPE_BY_FAMILY = FAMILIES.flat_map { |shape, families| families.map { |family| [family, shape] } }.to_h.freeze

  # Nil when no rule places the species.
  def self.match(scientific_name:, plant_type: nil, family: nil)
    genus, epithet = name_words(scientific_name)

    EXCEPTIONS["#{genus} #{epithet}"] ||
      SHAPE_BY_GENUS[genus] ||
      TYPES[normalise(plant_type)] ||
      SHAPE_BY_FAMILY[normalise(family)]
  end

  # A hybrid is written with "×" or the letter, before the genus or after it
  # ("x Fatshedera lizei", "Hatiora x graeseri"). The scan drops the sign, along
  # with quotes and brackets; the letter has to be dropped by hand.
  private_class_method def self.name_words(scientific_name)
    scientific_name.to_s.downcase.scan(/[[:alpha:]-]+/).without('x').first(2)
  end

  private_class_method def self.normalise(value)
    value.to_s.downcase.strip
  end
end
