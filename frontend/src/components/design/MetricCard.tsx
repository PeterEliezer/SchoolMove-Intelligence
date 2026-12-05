import type { LucideIcon } from 'lucide-react'

type MetricTone = 'teal' | 'amber' | 'green' | 'red' | 'navy'

interface MetricCardProps {
  label: string
  value: string | number
  caption?: string
  icon?: LucideIcon
  tone?: MetricTone
  loading?: boolean
}

const toneColors: Record<MetricTone, string> = {
  teal: 'var(--teal)',
  amber: 'var(--amber)',
  green: 'var(--green)',
  red: 'var(--red)',
  navy: 'var(--text)',
}

/** A calm, information-dense KPI tile for command-centre dashboards. */
export function MetricCard({
  label,
  value,
  caption,
  icon: Icon,
  tone = 'navy',
  loading = false,
}: MetricCardProps) {
  const color = toneColors[tone]

  return (
    <div className="ds-panel ds-interactive p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="ds-eyebrow">{label}</p>
        {Icon && (
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{
              color,
              backgroundColor: `color-mix(in srgb, ${color} 13%, transparent)`,
            }}
          >
            <Icon size={17} strokeWidth={2.1} />
          </span>
        )}
      </div>
      <p
        className={`ds-mono mt-4 text-3xl font-bold leading-none tracking-tight ${
          loading ? 'text-[var(--text-subtle)]' : 'text-[var(--text)]'
        }`}
      >
        {loading ? '—' : value}
      </p>
      {caption && <p className="mt-2 text-xs text-[var(--text-muted)]">{caption}</p>}
    </div>
  )
}
