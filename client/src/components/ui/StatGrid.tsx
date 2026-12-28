import type { ReactNode } from 'react'

const COLUMNS = {
  3: 'grid-cols-3',
  4: 'grid-cols-4',
} as const

export type Stat = { label: string; value: ReactNode }

export type StatGridProps = {
  stats: Stat[]
  columns: keyof typeof COLUMNS
}

export default function StatGrid({ stats, columns }: StatGridProps) {
  return (
    <dl className={`grid ${COLUMNS[columns]} gap-2.5`}>
      {stats.map((stat) => (
        <div key={stat.label} className="flex flex-col gap-0.5 px-3 py-2 rounded-md bg-paper-deep/40">
          <dt className="eyebrow-label text-ink-softer">{stat.label}</dt>
          <dd className="text-sm font-bold text-ink">{stat.value}</dd>
        </div>
      ))}
    </dl>
  )
}
