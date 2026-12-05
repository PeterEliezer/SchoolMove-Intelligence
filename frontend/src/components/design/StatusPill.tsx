import type { ReactNode } from 'react'

export type StatusTone = 'neutral' | 'teal' | 'amber' | 'green' | 'red' | 'navy'

interface StatusPillProps {
  children: ReactNode
  tone?: StatusTone
  dot?: boolean
  className?: string
}

/** Compact, accessible status label used across every workspace. */
export function StatusPill({
  children,
  tone = 'neutral',
  dot = false,
  className = '',
}: StatusPillProps) {
  const dotClass =
    tone === 'green'
      ? 'ds-status-dot--green'
      : tone === 'amber'
        ? 'ds-status-dot--amber'
        : tone === 'neutral'
          ? 'ds-status-dot--muted'
          : ''

  return (
    <span className={`pill pill-${tone} ${className}`}>
      {dot && <span aria-hidden="true" className={`ds-status-dot ${dotClass}`} />}
      {children}
    </span>
  )
}
