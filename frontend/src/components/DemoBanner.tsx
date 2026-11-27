import { AlertTriangle } from 'lucide-react'

/** Honest preview marker — this phase has no real authentication or live data. */
export function DemoBanner({ context }: { context: string }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-brand-amber/30 bg-brand-amber/10 px-4 py-3 text-xs text-navy">
      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-brand-amber" aria-hidden="true" />
      <p>
        <strong>PREVIEW MODE</strong> · {context}. No real authentication or student data is
        involved. Real login arrives in Phase 3.
      </p>
    </div>
  )
}
