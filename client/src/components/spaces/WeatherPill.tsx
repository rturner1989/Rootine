// OpenMeteoClient's schemes. scheme is a bare server string, so an unknown
// one falls back to sky rather than rendering unstyled.
const SCHEMES: Record<string, { pill: string; icon: string }> = {
  sky: { pill: 'bg-sky text-sky-deep ring-sky-deep/20', icon: 'bg-sky-deep text-paper' },
  frost: { pill: 'bg-frost text-frost-deep ring-frost-deep/20', icon: 'bg-frost-deep text-paper' },
  heat: { pill: 'bg-sunshine/30 text-sunshine-deep ring-sunshine-deep/20', icon: 'bg-sunshine-deep text-paper' },
}

const SIZES = {
  sm: { pill: 'gap-1 text-[10px]', icon: 'w-4 h-4 text-[9px]', label: 'max-w-[120px]' },
  md: { pill: 'gap-1.5 text-[11px] min-h-[20px]', icon: 'w-[18px] h-[18px] text-[10px]', label: '' },
} as const

export type WeatherPillProps = {
  icon: string
  label: string
  scheme: string
  size?: keyof typeof SIZES
  className?: string
}

export default function WeatherPill({ icon, label, scheme, size = 'md', className = '' }: WeatherPillProps) {
  const colours = SCHEMES[scheme] ?? SCHEMES.sky
  const sizing = SIZES[size]

  return (
    <span
      className={`inline-flex items-center pl-0.5 pr-2.5 py-0.5 rounded-full ring-1 ring-inset font-bold not-italic font-sans ${sizing.pill} ${colours.pill} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`shrink-0 rounded-full flex items-center justify-center ${sizing.icon} ${colours.icon}`}
      >
        {icon}
      </span>
      <span className={`truncate ${sizing.label}`}>{label}</span>
    </span>
  )
}
