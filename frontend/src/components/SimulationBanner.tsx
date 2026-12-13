import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { useHardwareStatus } from '../hooks/useHardwareStatus'

/**
 * Honest release marker. It flips to a connected state only when an
 * authenticated device has sent a recent heartbeat; otherwise it says clearly
 * that GPS data is manual or simulated.
 */
export function SimulationBanner({ context }: { context: string }) {
  const { connected, devicesOnline } = useHardwareStatus()

  if (connected) {
    return (
      <div className="flex items-start gap-2 rounded-xl border border-teal/30 bg-teal/10 px-4 py-3 text-xs text-navy">
        <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
        <p>
          <strong>HARDWARE CONNECTED</strong> · {context}.{' '}
          {devicesOnline > 0
            ? `${devicesOnline} vehicle device${devicesOnline === 1 ? '' : 's'} online. `
            : ''}
          Device-reported GPS and fingerprint events are live; other rows stay labelled by source.
          Alert delivery is still in-app only.
        </p>
      </div>
    )
  }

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
