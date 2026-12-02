import type { ReactNode } from 'react'

type Tone = 'neutral' | 'teal' | 'amber' | 'red' | 'green'

const tones: Record<Tone, string> = {
  neutral: 'border-slate-200 bg-slate-100 text-slate-600',
  teal: 'border-teal/30 bg-teal/10 text-teal',
  amber: 'border-brand-amber/30 bg-brand-amber/10 text-brand-amber',
  red: 'border-brand-red/30 bg-brand-red/10 text-brand-red',
  green: 'border-brand-green/30 bg-brand-green/10 text-brand-green',
}

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode
  tone?: Tone
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors duration-200 ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
