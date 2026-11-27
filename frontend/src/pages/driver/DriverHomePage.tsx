import { Link } from 'react-router-dom'
import { BusFront, ClipboardList, ShieldAlert, Users } from 'lucide-react'
import { DemoBanner } from '../../components/DemoBanner'
import { Badge, buttonClasses, Card, EmptyState, PageHeader } from '../../components/ui'

const assignments = [
  { label: 'Assigned bus', value: '—', detail: 'Bus assignment arrives in Phase 5' },
  { label: 'Assigned route', value: '—', detail: 'Routes arrive in Phase 6' },
  { label: 'Next departure', value: '—', detail: 'Schedules arrive in Phase 7' },
  { label: 'Students onboard', value: '—', detail: 'Passenger tracking arrives in Phase 9' },
]

export default function DriverHomePage() {
  return (
    <>
      <PageHeader title="Driver home" subtitle="Your transport duties at a glance" />
      <DemoBanner context="Driver home screen" />

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BusFront size={18} className="text-teal" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Current assignment</h2>
          </div>
          <Badge tone="amber">PHASE 12</Badge>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-4">
          {assignments.map((item) => (
            <div key={item.label}>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {item.label}
              </dt>
              <dd className="mt-1 text-lg font-bold text-slate-400">{item.value}</dd>
              <p className="text-[11px] text-slate-400">{item.detail}</p>
            </div>
          ))}
        </dl>
      </Card>

      <Card>
        <EmptyState
          icon={<ClipboardList size={20} aria-hidden="true" />}
          title="No active trip"
          description="Trip start and passenger controls will appear here when trip management is implemented in Phase 7."
        >
          <Link to="/driver/trip" className={buttonClasses('secondary', 'sm')}>
            View trip module
          </Link>
        </EmptyState>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Link to="/driver/passengers" className={buttonClasses('secondary', 'md')}>
          <Users size={16} aria-hidden="true" /> Passengers
        </Link>
        <Link to="/driver/incidents" className={buttonClasses('secondary', 'md')}>
          <ShieldAlert size={16} aria-hidden="true" /> Report incident
        </Link>
      </div>

      <p className="rounded-xl bg-navy/5 px-4 py-3 text-xs leading-relaxed text-slate-600">
        <strong>Safety note:</strong> Manual interactions will be restricted to stationary
        situations. This app must never encourage phone use while driving.
      </p>
    </>
  )
}
