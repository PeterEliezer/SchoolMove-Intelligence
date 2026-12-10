import { AlertTriangle } from 'lucide-react'

/** Honest release marker: authentication is real, vehicle hardware is not connected. */
export function SimulationBanner({ context }: { context: string }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-brand-amber/30 bg-brand-amber/10 px-4 py-3 text-xs text-navy">
      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-brand-amber" aria-hidden="true" />
      <p>
        <strong>SIMULATION NOTICE</strong> · {context}. GPS positions are manual or simulated and
        no vehicle hardware is connected yet.
      </p>
    </div>
  )
}
