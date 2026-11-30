import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BusFront, ClipboardList, ShieldAlert, Users } from 'lucide-react'
import { DemoBanner } from '../../components/DemoBanner'
import { Badge, buttonClasses, Card, EmptyState, PageHeader, Spinner } from '../../components/ui'
import { describeFleetError, listBuses } from '../../services/fleet'
import type { Bus } from '../../types/fleet'

const assignments = [
  { label: 'Assigned bus', value: '—', detail: 'Active buses assigned to you are listed below' },
  { label: 'Assigned route', value: '—', detail: 'Trip routes arrive in Phase 7' },
  { label: 'Next departure', value: '—', detail: 'Schedules arrive in Phase 7' },
  { label: 'Students onboard', value: '—', detail: 'Passenger tracking arrives in Phase 9' },
]

export default function DriverHomePage() {
  const [buses, setBuses] = useState<Bus[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    listBuses({ status: 'active', limit: 100 })
      .then((data) => {
        if (active) setBuses(data.items)
      })
      .catch((caught) => {
        if (active) setError(describeFleetError(caught))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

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

      <Card className="p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BusFront size={18} className="text-teal" aria-hidden="true" />
            <h2 className="text-sm font-semibold">My assigned buses</h2>
          </div>
          <Badge tone="green">PHASE 5</Badge>
        </div>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
            <Spinner /> Loading assigned buses…
          </div>
        ) : error ? (
          <p role="alert" className="mt-4 text-xs font-medium text-brand-red">{error}</p>
        ) : buses.length === 0 ? (
          <EmptyState
            icon={<BusFront size={20} aria-hidden="true" />}
            title="No active buses assigned"
            description="Ask the school office to link your driver profile to a bus."
          />
        ) : (
          <ul className="mt-4 space-y-2">
            {buses.map((bus) => (
              <li
                key={bus.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <span className="font-mono font-semibold">{bus.registration_number}</span>
                <span className="text-slate-600">{bus.name ?? 'Unnamed bus'}</span>
                <span className="text-slate-500">{bus.capacity} seats</span>
                <span className="text-slate-500">
                  {bus.device_id ? `Device ${bus.device_id}` : 'No device assigned'}
                </span>
                <Badge tone={bus.status === 'active' ? 'green' : 'amber'}>{bus.status}</Badge>
              </li>
            ))}
          </ul>
        )}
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
