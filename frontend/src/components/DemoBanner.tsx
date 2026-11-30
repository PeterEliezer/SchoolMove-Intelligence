import { AlertTriangle } from 'lucide-react'

/** Honest prototype marker: authentication is real, live school data is not. */
export function DemoBanner({ context }: { context: string }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-brand-amber/30 bg-brand-amber/10 px-4 py-3 text-xs text-navy">
      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-brand-amber" aria-hidden="true" />
      <p>
        <strong>PROTOTYPE BUILD</strong> · {context}. Sign-in is enforced, but no live student,
        GPS or hardware data is connected yet.
      </p>
    </div>
  )
}
