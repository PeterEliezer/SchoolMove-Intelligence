import type { ReactNode } from 'react'

interface SectionHeadingProps {
  title: string
  description?: string
  eyebrow?: string
  actions?: ReactNode
  className?: string
}

export function SectionHeading({
  title,
  description,
  eyebrow,
  actions,
  className = '',
}: SectionHeadingProps) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        {eyebrow && <p className="ds-eyebrow mb-1">{eyebrow}</p>}
        <h2 className="text-base font-bold text-[var(--text)]">{title}</h2>
        {description && (
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--text-muted)]">
            {description}
          </p>
        )}
      </div>
      {actions}
    </div>
  )
}
